import { Ratelimit } from "@upstash/ratelimit";
import type { Redis } from "@upstash/redis";
import type { DecodedDocument } from "@wiretext/engine";
import { nanoid } from "nanoid";

import { redis } from "@/lib/redis";
import { isValidDocument, parseValidDocument } from "@/lib/share-validation";

// The hosted short-link store: every write and read of a shared document goes
// through here, from the share API, the `/w/:id` page and the MCP server.
// Requires UPSTASH_* creds (see lib/redis.ts); without them each call throws a
// 503 ShareError.

export const MAX_PAYLOAD_BYTES = 100_000;
const SHORT_ID_LENGTH = 8;
// Attempts to mint a collision-free short id before giving up (nanoid(8)
// collisions are astronomically unlikely, so 3 is ample headroom).
const SHARE_ID_ATTEMPTS = 3;

/** A refusal that is safe to show the caller, with the HTTP status it maps to. */
export class ShareError extends Error {
  readonly retryAfter?: number;
  readonly status: number;
  constructor(message: string, status: number, retryAfter?: number) {
    super(message);
    this.name = "ShareError";
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

const createLimiter = (perMinute: number, prefix?: string) =>
  redis === null
    ? null
    : new Ratelimit({
        limiter: Ratelimit.slidingWindow(perMinute, "1 m"),
        prefix,
        redis,
      });

const shareLimiter = createLimiter(20);
const mcpLimiter = createLimiter(120, "@upstash/ratelimit/mcp");

const storeUnavailable = () =>
  new ShareError("Sharing store is temporarily unavailable", 503);

const requireStore = (): Redis => {
  if (redis === null) {
    throw new ShareError(
      "Sharing is not configured on this deployment. Self-hosting short links requires the UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN environment variables.",
      503
    );
  }
  return redis;
};

const enforceLimit = async (limiter: Ratelimit, ip: string): Promise<void> => {
  let result: { reset: number; success: boolean };
  try {
    result = await limiter.limit(ip);
  } catch {
    throw storeUnavailable();
  }
  if (!result.success) {
    const retryAfter = Math.max(
      1,
      Math.ceil((result.reset - Date.now()) / 1000)
    );
    throw new ShareError("Rate limit exceeded", 429, retryAfter);
  }
};

/** Count one new share link against the caller, or throw a ShareError. */
export const enforceShareLimit = async (ip: string): Promise<void> => {
  requireStore();
  if (shareLimiter !== null) {
    await enforceLimit(shareLimiter, ip);
  }
};

/**
 * Count one MCP request against the caller, or throw a ShareError. A
 * self-hosted deployment without a store has nowhere to count, so it is not
 * limited.
 */
export const enforceMcpLimit = async (ip: string): Promise<void> => {
  if (mcpLimiter !== null) {
    await enforceLimit(mcpLimiter, ip);
  }
};

/**
 * Persist the document under a `doc:` prefixed key, minting a fresh nanoid on
 * the rare collision. `nx: true` makes each write refuse to overwrite an
 * existing key, so a colliding id can never clobber another user's document.
 * No TTL is set: shared documents are intended to live indefinitely.
 * Returns the bare id (without the `doc:` prefix) or null if every attempt
 * collided.
 */
const storeDocument = async (
  client: Redis,
  data: string,
  attemptsLeft: number = SHARE_ID_ATTEMPTS
): Promise<string | null> => {
  if (attemptsLeft <= 0) {
    return null;
  }
  const id = nanoid(SHORT_ID_LENGTH);
  const result = await client.set(`doc:${id}`, data, { nx: true });
  if (result !== null) {
    return id;
  }
  return await storeDocument(client, data, attemptsLeft - 1);
};

/** Validate and store an encoded document, returning its short id. */
export const saveDocument = async (data: string): Promise<string> => {
  const client = requireStore();
  if (data.length > MAX_PAYLOAD_BYTES) {
    throw new ShareError("Payload too large", 413);
  }
  if (!isValidDocument(data)) {
    throw new ShareError("Invalid document", 400);
  }
  let id: string | null;
  try {
    id = await storeDocument(client, data);
  } catch {
    throw storeUnavailable();
  }
  if (id === null) {
    throw new ShareError(
      "Could not allocate a unique share id, please retry",
      500
    );
  }
  return id;
};

/**
 * Load a shared document by its short id, or null when there is none.
 *
 * Reads try the `doc:` prefixed key first, then fall back to the bare id. Links
 * minted before the prefix was introduced stored the document under the bare
 * id, so the fallback keeps those old `/w/:id` links working.
 */
export const loadDocument = async (
  id: string
): Promise<DecodedDocument | null> => {
  const client = requireStore();
  let data: string | null;
  try {
    data =
      (await client.get<string>(`doc:${id}`)) ?? (await client.get<string>(id));
  } catch {
    throw storeUnavailable();
  }
  return data === null || data === "" ? null : parseValidDocument(data);
};
