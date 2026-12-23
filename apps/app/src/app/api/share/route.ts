import { readBoundedText, resolveClientIp } from "@/lib/request";
import {
  enforceShareLimit,
  MAX_PAYLOAD_BYTES,
  saveDocument,
  ShareError,
} from "@/lib/share-store";
import { resolveShareOrigin } from "@/lib/share-validation";

// Mints short `/w/:id` share links by persisting an encoded document to Upstash
// Redis. Runs on the Edge runtime and is an untrusted-input boundary of the
// hosted service: requests are IP rate-limited, byte-capped while streaming, and
// structurally validated before storage. Without UPSTASH_* creds POST answers
// 503, while the client-side `#…` fragment share still works.
export const runtime = "edge";

const MAX_REQUEST_BYTES = MAX_PAYLOAD_BYTES + 1024;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** Extract the share payload from the request body, or throw a ShareError. */
const readPayload = async (req: Request): Promise<string> => {
  // Fast-reject declared oversized Content-Length before reading the stream
  const declaredBytes = Number(req.headers.get("content-length"));
  if (Number.isFinite(declaredBytes) && declaredBytes > MAX_REQUEST_BYTES) {
    throw new ShareError("Payload too large", 413);
  }
  let body: unknown;
  try {
    const raw = await readBoundedText(req, MAX_REQUEST_BYTES);
    if ("tooLarge" in raw) {
      throw new ShareError("Payload too large", 413);
    }
    body = JSON.parse(raw.text);
  } catch (error) {
    if (error instanceof ShareError) {
      throw error;
    }
    throw new ShareError("Invalid JSON", 400);
  }
  const value = isRecord(body) ? body.data : undefined;
  if (typeof value !== "string" || value.length === 0) {
    throw new ShareError("Missing data field", 400);
  }
  return value;
};

const handleSharePost = async (req: Request) => {
  try {
    await enforceShareLimit(resolveClientIp(req));
    const id = await saveDocument(await readPayload(req));
    const url = `${resolveShareOrigin(req.url)}/w/${id}`;
    return Response.json({ id, url }, { status: 201 });
  } catch (error) {
    if (!(error instanceof ShareError)) {
      throw error;
    }
    return Response.json(
      { error: error.message },
      {
        headers:
          error.retryAfter === undefined
            ? undefined
            : { "Retry-After": String(error.retryAfter) },
        status: error.status,
      }
    );
  }
};

export { handleSharePost as POST };
