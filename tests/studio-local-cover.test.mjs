import { describe, expect, it, vi } from "vitest";
import { storedCoverFile } from "../lib/studio-local-cover.ts";

describe("stored cover decoding without network access", () => {
  it.each([
    ["jpeg", "jpg"],
    ["png", "png"],
    ["webp", "webp"],
  ])("preserves %s bytes and MIME without fetch", async (format, extension) => {
    const network = vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Load failed"));
    try {
      const file = storedCoverFile("data:image/" + format + ";base64,AAH+/w==", "capa");
      expect(file.name).toBe("capa." + extension);
      expect(file.type).toBe("image/" + format);
      expect(Array.from(new Uint8Array(await file.arrayBuffer()))).toEqual([0, 1, 254, 255]);
      expect(network).not.toHaveBeenCalled();
    } finally {
      network.mockRestore();
    }
  });

  it.each([
    "https://example.com/foto.jpg",
    "data:image/svg+xml;base64,AAAA",
    "data:image/jpeg;base64,",
    "data:image/jpeg;base64,%%%!",
    "data:image/jpeg;base64," + "AAAA".repeat(Math.ceil((5 * 1024 * 1024 + 1) / 3)),
  ])("rejects invalid or oversized stored data", (dataUrl) => {
    expect(() => storedCoverFile(dataUrl, "capa")).toThrow();
  });
});
