import type { Layer, WireObject } from "@wiretext/engine";
import { encodeDocument } from "@wiretext/engine";
import { compressToEncodedURIComponent } from "lz-string";
import { describe, expect, it } from "vitest";

import {
  isValidDocument,
  isValidShortId,
  parseHashDocument,
  parseValidDocument,
  resolveShareOrigin,
} from "./share-validation";

const layer = (id: string, name = "Layer 1"): Layer => ({
  id,
  locked: false,
  name,
  visible: true,
});

const box = (id: string, layerId: string): WireObject => ({
  borderStyle: "single",
  height: 5,
  id,
  layerId,
  position: { col: 0, row: 0 },
  type: "box",
  width: 5,
  zIndex: 0,
});

/** Encode an arbitrary (possibly malformed) document body the way the engine
 *  does, so we can exercise inputs that decode but fail structural validation. */
const encodeRaw = (doc: unknown): string =>
  compressToEncodedURIComponent(JSON.stringify(doc));

describe("isValidDocument", () => {
  it("accepts a well-formed document", () => {
    const data = encodeDocument([box("obj-1", "layer-1")], [layer("layer-1")]);
    expect(isValidDocument(data)).toBe(true);
  });

  it("rejects a document with more than 500 objects", () => {
    const objects = Array.from({ length: 501 }, (_, i) =>
      box(`obj-${i}`, "layer-1")
    );
    const data = encodeDocument(objects, [layer("layer-1")]);
    expect(isValidDocument(data)).toBe(false);
  });

  it("rejects a document with more than 50 layers", () => {
    const layers = Array.from({ length: 51 }, (_, i) => layer(`layer-${i}`));
    const data = encodeDocument([box("obj-1", "layer-0")], layers);
    expect(isValidDocument(data)).toBe(false);
  });

  it("rejects an object with an unknown type", () => {
    const data = encodeRaw({
      layers: [layer("layer-1")],
      objects: [{ id: "obj-1", layerId: "layer-1", type: "circle" }],
      version: 2,
    });
    expect(isValidDocument(data)).toBe(false);
  });

  it("rejects an object missing its id", () => {
    const data = encodeRaw({
      layers: [layer("layer-1")],
      objects: [{ layerId: "layer-1", type: "box" }],
      version: 2,
    });
    expect(isValidDocument(data)).toBe(false);
  });

  it("rejects a layer missing its id", () => {
    const data = encodeRaw({
      layers: [{ locked: false, name: "Layer 1", visible: true }],
      objects: [],
      version: 2,
    });
    expect(isValidDocument(data)).toBe(false);
  });

  it("rejects a layer missing its name", () => {
    const data = encodeRaw({
      layers: [{ id: "layer-1", locked: false, visible: true }],
      objects: [],
      version: 2,
    });
    expect(isValidDocument(data)).toBe(false);
  });

  it("rejects a payload that decodes but whose objects are not an array", () => {
    const data = encodeRaw({
      layers: [],
      objects: "not-an-array",
      version: 2,
    });
    expect(isValidDocument(data)).toBe(false);
  });

  it("rejects a payload that decodes but whose layers are not an array", () => {
    const data = encodeRaw({
      layers: "not-an-array",
      objects: [],
      version: 2,
    });
    expect(isValidDocument(data)).toBe(false);
  });

  it("rejects a non-decodable string", () => {
    expect(isValidDocument("###not-a-valid-payload###")).toBe(false);
  });

  it("rejects a box missing required geometry fields", () => {
    const data = encodeRaw({
      layers: [layer("layer-1")],
      objects: [{ id: "obj-1", layerId: "layer-1", type: "box" }],
      version: 2,
    });
    expect(isValidDocument(data)).toBe(false);
    expect(parseValidDocument(data)).toBeNull();
  });

  it("rejects out-of-range coordinates or dimensions", () => {
    const data = encodeRaw({
      layers: [layer("layer-1")],
      objects: [
        {
          borderStyle: "single",
          height: 5,
          id: "obj-1",
          layerId: "layer-1",
          position: { col: 100_000, row: 0 },
          type: "box",
          width: 5,
          zIndex: 0,
        },
      ],
      version: 2,
    });
    expect(isValidDocument(data)).toBe(false);
  });

  it("accepts negative editor coordinates within bounds", () => {
    const data = encodeDocument(
      [
        {
          ...box("obj-1", "layer-1"),
          position: { col: -10, row: -4 },
        },
      ],
      [layer("layer-1")]
    );
    expect(parseValidDocument(data)).not.toBeNull();
  });
});

describe("parseHashDocument", () => {
  const table = (fields: Record<string, unknown>) =>
    encodeRaw({
      layers: [layer("layer-1")],
      objects: [
        {
          borderStyle: "single",
          columns: ["Name", "Role"],
          componentType: "table",
          height: 6,
          id: "obj-1",
          layerId: "layer-1",
          position: { col: 0, row: 0 },
          rows: [["Ada", "Engineer"]],
          type: "component",
          width: 30,
          zIndex: 0,
          ...fields,
        },
      ],
      version: 2,
    });

  it("reads a well-formed document", () => {
    expect(parseHashDocument(table({}))?.objects).toHaveLength(1);
  });

  it("rejects a field of the wrong type", () => {
    expect(parseHashDocument(table({ columns: "Name" }))).toBeNull();
    expect(parseHashDocument(table({ rows: ["Ada"] }))).toBeNull();
    expect(parseHashDocument(table({ position: null }))).toBeNull();
  });

  it("rejects text that is not a document", () => {
    expect(parseHashDocument("###not-a-valid-payload###")).toBeNull();
  });

  it("reads documents too big for the hosted store", () => {
    const objects = Array.from({ length: 501 }, (_, i) =>
      box(`obj-${i}`, "layer-0")
    );
    const layers = Array.from({ length: 51 }, (_, i) => layer(`layer-${i}`));
    const data = encodeDocument(objects, layers);
    expect(parseValidDocument(data)).toBeNull();
    expect(parseHashDocument(data)?.objects).toHaveLength(501);
  });

  it("migrates legacy bare-array links", () => {
    const data = encodeRaw([box("obj-1", "layer-1")]);
    expect(parseHashDocument(data)?.version).toBe(2);
  });
});

describe("isValidShortId", () => {
  it("accepts 8–21 char nanoid slugs", () => {
    expect(isValidShortId("abc12345")).toBe(true);
    expect(isValidShortId("aB3_xY9-zQ12345678901")).toBe(true);
  });

  it("rejects Redis key prefixes, colons, slashes, and out-of-range lengths", () => {
    expect(isValidShortId("@upstash/ratelimit:1.2.3.4")).toBe(false);
    expect(isValidShortId("doc:abc12345")).toBe(false);
    expect(isValidShortId("short")).toBe(false);
    expect(isValidShortId("a".repeat(22))).toBe(false);
  });
});

describe("resolveShareOrigin", () => {
  it("derives origin strictly from the request URL", () => {
    expect(resolveShareOrigin("https://wiretext.app/api/share")).toBe(
      "https://wiretext.app"
    );
    expect(resolveShareOrigin("http://localhost:36000/api/share")).toBe(
      "http://localhost:36000"
    );
  });

  it("falls back to canonical origin for non-http URLs", () => {
    expect(resolveShareOrigin("file:///etc/passwd")).toBe(
      "https://wiretext.app"
    );
  });
});
