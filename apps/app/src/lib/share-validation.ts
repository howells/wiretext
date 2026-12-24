import type { DecodedDocument } from "@wiretext/engine";
import { decodeDocument } from "@wiretext/engine";
import { documentSchema, storedDocumentSchema } from "@wiretext/schemas";

const SHORT_ID_RE = /^[A-Za-z0-9_-]{8,21}$/u;

/** Validate a `/w/:id` slug before it is used as a Redis lookup key. */
export const isValidShortId = (id: string): boolean => SHORT_ID_RE.test(id);

/**
 * Derive the public origin for a share URL from the request URL itself rather
 * than spoofable `Origin`, `Host`, or `X-Forwarded-Proto` headers.
 */
export const resolveShareOrigin = (reqUrl: string): string => {
  try {
    const parsed = new URL(reqUrl);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.origin;
    }
  } catch {
    // Fall through to canonical host when reqUrl is unparseable.
  }
  return "https://wiretext.app";
};

/**
 * Decode and structurally validate a shared document payload. Returns the
 * decoded document when valid, or null on any decompression, size, or schema
 * violation.
 */
export const parseValidDocument = (data: string): DecodedDocument | null => {
  const doc = decodeDocument(data);
  if (!doc) {
    return null;
  }
  const result = storedDocumentSchema.safeParse(doc);
  return result.success ? doc : null;
};

/**
 * Decode and validate the document in a self-contained `#…` link, or null when
 * the link is damaged. These links may exceed the hosted store's size limits.
 */
export const parseHashDocument = (hash: string): DecodedDocument | null => {
  const doc = decodeDocument(hash);
  return documentSchema.safeParse(doc).success ? doc : null;
};

/** Structural validation beyond what decodeDocument checks. */
export const isValidDocument = (data: string): boolean =>
  parseValidDocument(data) !== null;
