import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { decodeDocument, encodeDocument } from "@wiretext/engine";
import type { Layer, WireObject } from "@wiretext/engine";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import { createMcpServer } from "./mcp-server";
import { parseValidDocument } from "./share-validation";

const ORIGIN = "https://wiretext.app";

const connect = async () => {
  const saved = new Map<string, string>();
  const server = createMcpServer({
    load: async (id) => {
      const data = saved.get(id);
      return await Promise.resolve(
        data === undefined ? null : parseValidDocument(data)
      );
    },
    origin: ORIGIN,
    save: async (data) => {
      const id = `saved${String(saved.size).padStart(3, "0")}`;
      saved.set(id, data);
      return await Promise.resolve(id);
    },
  });
  const client = new Client({ name: "test", version: "0.0.0" });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  await client.connect(clientSide);

  const call = async (name: string, args: Record<string, unknown>) => {
    const result = await client.callTool({ arguments: args, name });
    const content = z
      .array(z.object({ text: z.string() }))
      .parse(result.content);
    return {
      isError: result.isError === true,
      texts: content.map((item) => item.text),
    };
  };
  return { call, client, saved };
};

const HELLO = {
  objects: [{ height: 5, label: "Hello", type: "box", width: 20 }],
};

const layer: Layer = {
  id: "layer-1",
  locked: false,
  name: "Layer 1",
  visible: true,
};

const box = (col: number, label: string): WireObject => ({
  borderStyle: "single",
  height: 5,
  id: `box-${label}`,
  label,
  layerId: layer.id,
  position: { col, row: col },
  type: "box",
  width: 20,
  zIndex: 0,
});

describe("createMcpServer", () => {
  it("lists its tools and says which ones only read", async () => {
    const { client } = await connect();
    const { tools } = await client.listTools();
    expect(
      tools.map((tool) => [tool.name, tool.annotations?.readOnlyHint])
    ).toStrictEqual([
      ["create_wireframe", false],
      ["render_wireframe", true],
      ["read_wireframe", true],
    ]);
  });

  it("renders without saving anything", async () => {
    const { call, saved } = await connect();
    const { isError, texts } = await call("render_wireframe", HELLO);
    expect(isError).toBe(false);
    expect(texts[0]).toContain("│      Hello       │");
    expect(saved.size).toBe(0);
  });

  it("reads back what it created, and can create it again", async () => {
    const { call } = await connect();
    const created = await call("create_wireframe", HELLO);
    expect(created.texts).toStrictEqual([`${ORIGIN}/w/saved000`]);

    const read = await call("read_wireframe", { url: created.texts[0] });
    expect(read.isError).toBe(false);
    expect(read.texts[0]).toContain("Hello");
    const doc = z
      .record(z.string(), z.unknown())
      .parse(JSON.parse(read.texts[1] ?? ""));

    const again = await call("create_wireframe", doc);
    expect(again).toStrictEqual({
      isError: false,
      texts: [`${ORIGIN}/w/saved001`],
    });
    const reread = await call("read_wireframe", { url: again.texts[0] });
    expect(reread.texts).toStrictEqual(read.texts);
  });

  it("reads a link that carries its document, back on the grid", async () => {
    const { call } = await connect();
    const data = encodeDocument([box(-4, "Edited")], [layer]);
    expect(decodeDocument(data)?.objects[0]?.position.col).toBe(-4);
    const { isError, texts } = await call("read_wireframe", {
      url: `${ORIGIN}/#${data}`,
    });
    expect(isError).toBe(false);
    expect(texts[0]).toContain("Edited");
    expect(JSON.parse(texts[1] ?? "")).toMatchObject({
      objects: [{ position: { col: 1, row: 1 } }],
    });
  });

  it.each([
    ["wiretext", "Not a link"],
    ["https://example.com/w/abc12345", "Not a Wiretext share link"],
    [`${ORIGIN}/showcase`, "Not a Wiretext share link"],
    [`${ORIGIN}/w/abc12345`, "No wireframe was found"],
    [`${ORIGIN}/#nonsense`, "does not contain a valid wireframe"],
  ])("explains why it cannot read %s", async (url, message) => {
    const { call } = await connect();
    const { isError, texts } = await call("read_wireframe", { url });
    expect(isError).toBe(true);
    expect(texts[0]).toContain(message);
  });

  it("refuses drawings too large to render", async () => {
    const { call } = await connect();
    const huge = await call("render_wireframe", {
      objects: [{ height: 2000, type: "box", width: 2000 }],
    });
    expect(huge.isError).toBe(true);
    expect(huge.texts[0]).toContain("too large an area");

    const many = await call("render_wireframe", {
      objects: Array.from({ length: 501 }, () => ({ type: "box" })),
    });
    expect(many.isError).toBe(true);
    expect(many.texts[0]).toContain("at most 500 objects");
  });

  it("still returns the objects of a drawing too large to preview", async () => {
    const { call } = await connect();
    const data = encodeDocument([box(1900, "Far")], [layer]);
    const { isError, texts } = await call("read_wireframe", {
      url: `${ORIGIN}/#${data}`,
    });
    expect(isError).toBe(false);
    expect(texts[0]).toContain("No preview");
    expect(texts[1]).toContain("Far");
  });
});
