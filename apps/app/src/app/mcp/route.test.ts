import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { describe, expect, it } from "vitest";

import { POST } from "./route";

const ENDPOINT = "https://wiretext.app/mcp";

const post = async (body: string) =>
  await POST(
    new Request(ENDPOINT, {
      body,
      headers: {
        Accept: "application/json, text/event-stream",
        "Content-Type": "application/json",
      },
      method: "POST",
    })
  );

// These run without Upstash credentials, as a self-hosted deployment would.
describe("POST /mcp", () => {
  it("serves an MCP client over HTTP", async () => {
    const client = new Client({ name: "test", version: "0.0.0" });
    await client.connect(
      new StreamableHTTPClientTransport(new URL(ENDPOINT), {
        fetch: async (url, init) =>
          init?.method === "POST"
            ? await POST(new Request(url, init))
            : new Response(null, { status: 405 }),
      })
    );
    const rendered = await client.callTool({
      arguments: { objects: [{ label: "Hi", type: "box" }] },
      name: "render_wireframe",
    });
    expect(JSON.stringify(rendered.content)).toContain("Hi");

    const created = await client.callTool({
      arguments: { objects: [{ label: "Hi", type: "box" }] },
      name: "create_wireframe",
    });
    expect(created.isError).toBe(true);
    expect(JSON.stringify(created.content)).toContain("not configured");
    await client.close();
  });

  it("rejects batches, bad JSON and oversized bodies", async () => {
    const ping = { id: 1, jsonrpc: "2.0", method: "ping" };
    const batch = await post(JSON.stringify([ping, ping]));
    expect(batch.status).toBe(400);
    await expect(batch.json()).resolves.toMatchObject({
      error: { code: -32_600 },
    });
    const invalid = await post("{");
    expect(invalid.status).toBe(400);
    const oversized = await post("x".repeat(1_000_001));
    expect(oversized.status).toBe(413);
  });
});
