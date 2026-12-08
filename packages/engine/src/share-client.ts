import type { MinimalObject } from "./defaults";
import { fillDefaults } from "./defaults";
import { resolveLayers } from "./layers";
import { addPadding } from "./padding";
import type { Layer, WireObject } from "./types";

/** Production Wiretext host. */
export const DEFAULT_BASE_URL = "https://wiretext.app";

const DEFAULT_SHARE_TIMEOUT_MS = 15_000;
// oxlint-disable-next-line no-control-regex -- rejecting control characters in URLs is intentional
const CONTROL_CHARS_RE = /[\u{0}-\u{1F}]/u;

export type ShareClientErrorKind =
  | "api"
  | "invalid_url"
  | "malformed"
  | "network";

export class ShareClientError extends Error {
  readonly kind: ShareClientErrorKind;
  constructor(message: string, kind: ShareClientErrorKind) {
    super(message);
    this.name = "ShareClientError";
    this.kind = kind;
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Validate and normalize a Wiretext API base URL (protocol + host + optional
 * port). Rejects non-http(s) schemes, embedded credentials, non-root paths,
 * query strings, and fragments, returning `parsed.origin` without a trailing slash.
 */
export const normalizeBaseUrl = (baseUrl: string): string => {
  if (CONTROL_CHARS_RE.test(baseUrl)) {
    throw new ShareClientError(
      "Invalid base URL: contains control characters",
      "invalid_url"
    );
  }
  let parsed: URL;
  try {
    parsed = new URL(baseUrl);
  } catch {
    throw new ShareClientError(
      `Invalid base URL: "${baseUrl}" is not a valid URL`,
      "invalid_url"
    );
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new ShareClientError(
      "Invalid base URL: must use http or https protocol",
      "invalid_url"
    );
  }
  if (parsed.username !== "" || parsed.password !== "") {
    throw new ShareClientError(
      "Invalid base URL: must not contain credentials",
      "invalid_url"
    );
  }
  if (parsed.pathname !== "/") {
    throw new ShareClientError(
      "Invalid base URL: must not contain a path",
      "invalid_url"
    );
  }
  if (parsed.search !== "" || parsed.hash !== "") {
    throw new ShareClientError(
      "Invalid base URL: must not contain query string or fragment",
      "invalid_url"
    );
  }
  return parsed.origin;
};

/** Validate a URL returned by a remote share endpoint before emitting/opening it. */
export const validateShareUrl = (url: string): string => {
  if (CONTROL_CHARS_RE.test(url)) {
    throw new ShareClientError(
      "Malformed share response: url contains control characters",
      "malformed"
    );
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new ShareClientError(
      "Malformed share response: invalid url",
      "malformed"
    );
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new ShareClientError(
      "Malformed share response: url must use http or https protocol",
      "malformed"
    );
  }
  return parsed.href;
};

/** Run the canonical fillDefaults -> resolveLayers -> addPadding pipeline. */
export const prepareDocument = (
  objects: MinimalObject[],
  userLayers?: readonly { id: string; name: string }[],
  padding = 1
): { layers: Layer[]; objects: WireObject[] } => {
  const { objects: filled, layer: defaultLayer } = fillDefaults(objects);
  const { objects: resolved, layers } = resolveLayers(
    filled,
    defaultLayer,
    userLayers
  );
  return { layers, objects: addPadding(resolved, padding) };
};

const tryParseJson = async (res: Response): Promise<unknown> => {
  try {
    return await res.json();
  } catch {
    return null;
  }
};

const getErrorMessage = (body: unknown): string | undefined => {
  if (isRecord(body) && typeof body.error === "string") {
    return body.error;
  }
  return undefined;
};

const parseShareResponse = (body: unknown): { id: string; url: string } => {
  if (
    isRecord(body) &&
    typeof body.id === "string" &&
    body.id.length > 0 &&
    typeof body.url === "string"
  ) {
    return { id: body.id, url: validateShareUrl(body.url) };
  }
  throw new ShareClientError(
    "Malformed share response: missing id or url",
    "malformed"
  );
};

/** POST an encoded document to `<baseUrl>/api/share` with a timeout and response validation. */
export const postShareDocument = async (
  baseUrl: string,
  data: string,
  timeoutMs = DEFAULT_SHARE_TIMEOUT_MS
): Promise<{ id: string; url: string }> => {
  const origin = normalizeBaseUrl(baseUrl);
  let res: Response;
  try {
    res = await fetch(`${origin}/api/share`, {
      body: JSON.stringify({ data }),
      headers: { "Content-Type": "application/json" },
      method: "POST",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new ShareClientError(
      `Could not reach the Wiretext API at ${origin}`,
      "network"
    );
  }
  if (!res.ok) {
    const body = await tryParseJson(res);
    throw new ShareClientError(
      `Share failed (${res.status}): ${getErrorMessage(body) ?? res.statusText}`,
      "api"
    );
  }
  const body = await tryParseJson(res);
  return parseShareResponse(body);
};
