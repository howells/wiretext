import { describe, expect, it } from "vitest";

import {
  DEFAULT_BASE_URL,
  normalizeBaseUrl,
  prepareDocument,
  ShareClientError,
  validateShareUrl,
} from "./share-client";

const urlWithScheme = (scheme: string): string => `${scheme}://example.com`;

describe("normalizeBaseUrl", () => {
  it("normalizes trailing slashes to origin", () => {
    expect(normalizeBaseUrl("https://wiretext.app/")).toBe(DEFAULT_BASE_URL);
    expect(normalizeBaseUrl("http://localhost:36000/")).toBe(
      "http://localhost:36000"
    );
  });

  it("rejects non-http protocols, credentials, paths, queries, and fragments", () => {
    for (const bad of [
      "not a url",
      urlWithScheme("ftp"),
      "https://user:pass@wiretext.app",
      "https://wiretext.app/subpath",
      "https://wiretext.app?a=1",
      "https://wiretext.app#frag",
    ]) {
      expect(() => normalizeBaseUrl(bad)).toThrow(ShareClientError);
    }
  });
});

describe("validateShareUrl", () => {
  it("accepts http and https URLs", () => {
    expect(validateShareUrl("https://wiretext.app/w/abc12345")).toBe(
      "https://wiretext.app/w/abc12345"
    );
  });

  it("rejects non-http(s) protocols and control characters", () => {
    expect(() => validateShareUrl("file:///etc/passwd")).toThrow(
      ShareClientError
    );
    expect(() =>
      validateShareUrl(`https://wiretext.app/w/abc${String.fromCodePoint(10)}`)
    ).toThrow(ShareClientError);
  });
});

describe("prepareDocument", () => {
  it("fills defaults, resolves layers, and pads objects", () => {
    const { objects, layers } = prepareDocument([{ type: "box" }]);
    expect(layers).toHaveLength(1);
    expect(objects).toHaveLength(1);
    expect(objects[0]?.position).toEqual({ col: 1, row: 1 });
  });
});
