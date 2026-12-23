import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";

import { createMcpServer } from "@/lib/mcp-server";
import { readBoundedText, resolveClientIp } from "@/lib/request";
import {
  enforceMcpLimit,
  enforceShareLimit,
  loadDocument,
  saveDocument,
  ShareError,
} from "@/lib/share-store";
import { resolveShareOrigin } from "@/lib/share-validation";

// The hosted MCP server. It is stateless: each POST is answered in full with
// JSON, so there is no session and no stream to hold open, and any other method
// gets the 405 that the MCP spec allows. It needs no login, so like /api/share
// it is an untrusted-input boundary: IP rate-limited, byte-capped, and one
// message per request so a batch cannot get around the limit.
export const maxDuration = 30;

const MAX_REQUEST_BYTES = 1_000_000;

const rpcError = (
  status: number,
  code: number,
  message: string,
  headers?: HeadersInit
) =>
  Response.json(
    { error: { code, message }, id: null, jsonrpc: "2.0" },
    { headers, status }
  );

const handleMcpPost = async (req: Request) => {
  const ip = resolveClientIp(req);
  try {
    await enforceMcpLimit(ip);
  } catch (error) {
    if (!(error instanceof ShareError)) {
      throw error;
    }
    return rpcError(
      error.status,
      -32_000,
      error.message,
      error.retryAfter === undefined
        ? undefined
        : { "Retry-After": String(error.retryAfter) }
    );
  }

  const raw = await readBoundedText(req, MAX_REQUEST_BYTES);
  if ("tooLarge" in raw) {
    return rpcError(413, -32_000, "Request too large");
  }
  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(raw.text);
  } catch {
    return rpcError(400, -32_700, "Parse error: Invalid JSON");
  }
  if (Array.isArray(parsedBody)) {
    return rpcError(400, -32_600, "Batch requests are not supported");
  }

  const server = createMcpServer({
    load: loadDocument,
    origin: resolveShareOrigin(req.url),
    save: async (data) => {
      await enforceShareLimit(ip);
      return await saveDocument(data);
    },
  });
  const transport = new WebStandardStreamableHTTPServerTransport({
    enableJsonResponse: true,
  });
  await server.connect(transport);
  return await transport.handleRequest(req, { parsedBody });
};

export { handleMcpPost as POST };
