import assert from "node:assert/strict";
import { resolveObjectURL } from "node:buffer";
import { test } from "vitest";
import { prepareStudioCropSource } from "@/components/organizer/studio-crop-source";

test("crop sources accept local and HTTP images without creating markup or fetch requests", async () => {
  for (const url of ["/images/logo.png", "/invite-assets/flower.jpg", "/invite-assets/natal.svg", "https://images.unsplash.com/photo-123?auto=format", "https://res.cloudinary.com/demo/image/upload/v123/photo.webp", "http://127.0.0.1:3100/photo.png"]) {
    const source = await prepareStudioCropSource(url);
    assert.equal(source.url, url); source.release();
  }
});

test("crop sources reject executable schemes, SVG, document formats and ambiguous URLs", async () => {
  for (const url of ["javascript:alert(1)", "data:text/html;base64,PHN2Zz4=", "data:image/svg+xml;base64,PHN2Zy8+", "https://example.test/image.svg", "/images/image.%73vg", "/invite-assets/natal.svg?x=1", "/invite-assets/other.svg", "https://example.test/image.png?format=svg", "https://res.cloudinary.com/demo/image/upload/f_svg/photo.jpg", "blob:https://example.test/unknown", "//example.test/photo.jpg", "/\\example.test/photo.jpg", "https://user:secret@example.test/photo.jpg", "https://example.test/\nphoto.jpg", "relative.png"]) {
    await assert.rejects(prepareStudioCropSource(url), undefined, url);
  }
});

test("crop file boundary rejects spoofed rasters and releases only its own object URL", async () => {
  const png = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);
  for (const input of [new File(["<svg/>"], "image.svg", { type: "image/svg+xml" }), new File(["<svg/>"], "image.png", { type: "image/png" }), "data:image/png;base64," + btoa("<svg/>"), "data:image/jpeg;base64," + Buffer.from(png).toString("base64")]) {
    await assert.rejects(prepareStudioCropSource(input));
  }
  for (const [mime, bytes] of [["image/png", png], ["image/jpeg", Uint8Array.from([255, 216, 255, 224])], ["image/webp", Buffer.from("RIFF0000WEBP")]]) {
    for (const input of [new File([bytes], "image", { type: mime }), "data:" + mime + ";base64," + Buffer.from(bytes).toString("base64")]) {
      const source = await prepareStudioCropSource(input);
      assert.match(source.url, /^blob:/); assert.ok(resolveObjectURL(source.url));
      source.release(); assert.equal(resolveObjectURL(source.url), undefined);
    }
  }
});
