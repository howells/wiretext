import { Ratelimit } from "@upstash/ratelimit";
import type { Redis } from "@upstash/redis";
import { nanoid } from "nanoid";

import { redis } from "@/lib/redis";
import { isValidDocument, resolveShareOrigin } from "@/lib/share-validation";

// Mints short `/w/:id` share links by persisting an encoded document to Upstash
// Redis. Runs on the Edge runtime and is the untrusted-input boundary of the
// hosted service: requests are IP rate-limited, byte-capped while streaming, and
// structurally validated before storage. Requires UPSTASH_* creds (see
// lib/redis.ts) — without them `redis` is null and POST answers 503, while the
// client-side `#…` fragment share still works.
export const runtime = "edge";

const MAX_PAYLOAD_BYTES = 100_000;
const MAX_REQUEST_BYTES = MAX_PAYLOAD_BYTES + 1024;
const PAYLOAD_TOO_LARGE_ERROR = "Payload too large";
const SHORT_ID_LENGTH = 8;
// Attempts to mint a collision-free short id before giving up (nanoid(8)
// collisions are astronomically unlikely, so 3 is ample headroom).
const SHARE_ID_ATTEMPTS = 3;

const ratelimit =
  redis === null
    ? null
    : new Ratelimit({
        limiter: Ratelimit.slidingWindow(20, "1 m"),
        redis,
      });

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const readChunks = async (
  reader: ReadableStreamDefaultReader<Uint8Array>,
  maxBytes: number,
  chunks: Uint8Array[],
  total: number
): Promise<{ chunks: Uint8Array[]; total: number } | { tooLarge: true }> => {
  const { done, value } = await reader.read();
  if (done) {
    return { chunks, total };
  }
  const nextTotal = total + value.byteLength;
  if (nextTotal > maxBytes) {
    await reader.cancel();
    return { tooLarge: true };
  }
  chunks.push(value);
  return await readChunks(reader, maxBytes, chunks, nextTotal);
};

/** Read the request body up to `maxBytes` so chunked requests cannot OOM. */
const readBoundedText = async (
  req: Request,
  maxBytes: number
): Promise<{ text: string } | { tooLarge: true }> => {
  if (req.body === null) {
    return { text: "" };
  }
  const result = await readChunks(req.body.getReader(), maxBytes, [], 0);
  if ("tooLarge" in result) {
    return result;
  }
  const combined = new Uint8Array(result.total);
  let offset = 0;
  for (const chunk of result.chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { text: new TextDecoder().decode(combined) };
};

/** Extract the share payload from the request body, or an error response. */
const readPayload = async (
  req: Request
): Promise<{ data: string } | { error: Response }> => {
  try {
    const raw = await readBoundedText(req, MAX_REQUEST_BYTES);
    if ("tooLarge" in raw) {
      return {
        error: Response.json(
          { error: PAYLOAD_TOO_LARGE_ERROR },
          { status: 413 }
        ),
      };
    }
    const body: unknown = JSON.parse(raw.text);
    const value = isRecord(body) ? body.data : undefined;
    if (typeof value !== "string" || value.length === 0) {
      return {
        error: Response.json({ error: "Missing data field" }, { status: 400 }),
      };
    }
    if (value.length > MAX_PAYLOAD_BYTES) {
      return {
        error: Response.json(
          { error: PAYLOAD_TOO_LARGE_ERROR },
          { status: 413 }
        ),
      };
    }
    return { data: value };
  } catch {
    return {
      error: Response.json({ error: "Invalid JSON" }, { status: 400 }),
    };
  }
};

const resolveClientIp = (req: Request): string => {
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp !== undefined && realIp.length > 0) {
    return realIp;
  }
  const forwarded = req.headers.get("x-forwarded-for");
  const firstHop = forwarded?.split(",")[0]?.trim();
  return firstHop !== undefined && firstHop.length > 0 ? firstHop : "anonymous";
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

const handleSharePost = async (req: Request) => {
  // Without Upstash credentials there is no store to write to; degrade
  // gracefully so a self-hosted clone doesn't 500. The client falls back to a
  // `#…` fragment share (see editor-shell.tsx).
  if (redis === null || ratelimit === null) {
    return Response.json(
      {
        error:
          "Sharing is not configured on this deployment. Self-hosting short links requires the UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN environment variables.",
      },
      { status: 503 }
    );
  }

  // Rate limit by client IP
  const ip = resolveClientIp(req);
  let rateResult: { reset: number; success: boolean };
  try {
    rateResult = await ratelimit.limit(ip);
  } catch {
    return Response.json(
      { error: "Sharing store is temporarily unavailable" },
      { status: 503 }
    );
  }
  if (!rateResult.success) {
    const retryAfter = Math.max(
      1,
      Math.ceil((rateResult.reset - Date.now()) / 1000)
    );
    return Response.json(
      { error: "Rate limit exceeded" },
      {
        headers: {
          "Retry-After": String(retryAfter),
        },
        status: 429,
      }
    );
  }

  // Fast-reject declared oversized Content-Length before reading the stream
  const contentLength = req.headers.get("content-length");
  if (contentLength !== null && contentLength !== "") {
    const declaredBytes = Number(contentLength);
    if (Number.isFinite(declaredBytes) && declaredBytes > MAX_REQUEST_BYTES) {
      return Response.json({ error: PAYLOAD_TOO_LARGE_ERROR }, { status: 413 });
    }
  }

  const payload = await readPayload(req);
  if ("error" in payload) {
    return payload.error;
  }
  const { data } = payload;

  // Validate document structure
  if (!isValidDocument(data)) {
    return Response.json({ error: "Invalid document" }, { status: 400 });
  }

  // Generate short ID and store under the `doc:` prefix (retrying on collision)
  let id: string | null;
  try {
    id = await storeDocument(redis, data);
  } catch {
    return Response.json(
      { error: "Sharing store is temporarily unavailable" },
      { status: 503 }
    );
  }
  if (id === null) {
    return Response.json(
      { error: "Could not allocate a unique share id, please retry" },
      { status: 500 }
    );
  }

  const url = `${resolveShareOrigin(req.url)}/w/${id}`;

  return Response.json({ id, url }, { status: 201 });
};

export { handleSharePost as POST };
