import assert from "node:assert/strict";
import { test } from "vitest";
import sharp from "sharp";
import { imageFixture, uploadDependencies, successfulImageProvider } from "./helpers/security-images-vitest.mjs";

import * as policy from "../lib/cloudinary-upload-policy";
import { importSecurityModule } from "./helpers/security-module-vitest.mjs";
import { sanitizeImage, InvalidImageError } from "../lib/image-sanitizer";
const owner = { type: "organization", id: "507f1f77bcf86cd799439011" };
const eventId = "507f1f77bcf86cd799439012";
const assetUrl = (id = owner.id) => `https://res.cloudinary.com/fixture/image/upload/v123/conviteplus/events/organization/${id}/cover/12345678-abcd-4321-abcd-123456789012.png`;
const multipart = bytes => { const body = new FormData(); body.set("file", new File([bytes], "photo.png", { type: "image/png" })); return new Request("https://fixture.test/upload", { method: "POST", body }); };

test("server decoder rejects disguised, truncated, oversized and compressed huge images", async () => {
  for (const [bytes, mime, limit] of [
    [Buffer.from('<svg onload="alert(1)"></svg>'), "image/png", 1024],
    [Buffer.from([255, 216, 255, 0]), "image/jpeg", 1024],
    [await imageFixture(), "image/jpeg", 1024],
    [await imageFixture(), "image/png", 10],
  ]) await assert.rejects(sanitizeImage(bytes, mime, limit), InvalidImageError);
  const bomb = await sharp({ create: { width: 5000, height: 5000, channels: 3, background: "white" } }).png().toBuffer();
  assert.ok(bomb.length < 5 * 1024 * 1024);
  await assert.rejects(sanitizeImage(bomb, "image/png", 5 * 1024 * 1024), InvalidImageError);
});

test("decoded JPEG PNG and WebP preserve pixels and orientation while stripping metadata and trailing payload", async () => {
  for (const format of ["jpeg", "png", "webp"]) {
    const original = await imageFixture(format, { metadata: true });
    const before = await sharp(original).metadata(); assert.ok(before.exif);
    const result = await sanitizeImage(Buffer.concat([original, Buffer.from("<script>private-payload</script>")]), "image/" + format, 5 * 1024 * 1024);
    const after = await sharp(result.bytes).metadata();
    assert.equal(after.exif, undefined); assert.equal(after.icc, undefined); assert.equal(after.orientation, undefined);
    assert.equal(after.width, 5); assert.equal(after.height, 8);
    assert.equal(result.bytes.includes(Buffer.from("private-payload")), false);
    if (format !== "jpeg") assert.equal(after.hasAlpha, true);
  }
});

test("server upload signs only verified pixels, uses owner folders and commits a receipt before returning", async () => {
  const calls = [], { uploader, receipts } = await uploadDependencies();
  const original = globalThis.fetch; globalThis.fetch = successfulImageProvider(calls);
  try {
    const url = await uploader.uploadEventImage(multipart(await imageFixture("png", { metadata: true })), owner, "cover", 5 * 1024 * 1024);
    assert.equal(calls.length, 1); assert.equal(calls[0].options.redirect, "error");
    assert.equal(calls[0].url, "https://api.cloudinary.com/v1_1/fixture/image/upload");
    assert.match(calls[0].options.body.get("folder"), new RegExp("organization/" + owner.id + "/cover$"));
    assert.equal(calls[0].options.body.get("overwrite"), "false");
    assert.equal((await sharp(Buffer.from(await calls[0].options.body.get("file").arrayBuffer())).metadata()).exif, undefined);
    assert.equal(receipts.length, 1); assert.equal(receipts[0].url, url); assert.equal(receipts[0].ownerId, owner.id);
    assert.deepEqual(receipts[0].eventIds, []); assert.equal(policy.managedEventImage(url).ownerId, owner.id);
  } finally { globalThis.fetch = original; }
});

test("invalid provider resource or failed ownership receipt never returns a usable upload response", async () => {
  const original = globalThis.fetch;
  try {
    const { uploader, receipts } = await uploadDependencies();
    globalThis.fetch = async () => Response.json({ resource_type: "raw", public_id: "other", format: "html", bytes: 10, secure_url: "https://attacker.test/file.png" });
    await assert.rejects(uploader.uploadEventImage(multipart(await imageFixture()), owner, "cover", 1024 * 1024));
    assert.equal(receipts.length, 0);
    let called = false;
    const failing = await importSecurityModule("lib/event-image-upload.ts", {
      "@/lib/mongodb": async () => {}, "@/lib/admin-settings": { getCloudinaryCredentials: async () => ({ cloudName: "fixture", apiKey: "key", apiSecret: "secret" }) },
      "@/models/ManagedImageDB": { create: async () => { called = true; throw new Error("receipt failed"); } },
    });
    globalThis.fetch = successfulImageProvider();
    await assert.rejects(failing.uploadEventImage(multipart(await imageFixture()), owner, "cover", 1024 * 1024), /receipt failed/);
    assert.equal(called, true);
  } finally { globalThis.fetch = original; }
});

test("ownership claims run inside the event transaction and reject foreign, deleted and unregistered assets", async () => {
  const calls = [], session = { fixture: true };
  const service = await importSecurityModule("lib/managed-event-images.ts", { "@/models/ManagedImageDB": { updateOne: async (filter, update, options) => {
    calls.push({ filter, update, options });
    return { matchedCount: filter.publicId.includes("/" + owner.id + "/") && filter.url === assetUrl() ? 1 : 0 };
  } } });
  await service.claimEventImages({ image: assetUrl(), nested: [{ image: assetUrl() }] }, owner, eventId, session);
  assert.equal(calls.length, 1); assert.equal(calls[0].filter.state, "active"); assert.deepEqual(calls[0].filter.$or[0], { ownerType: "organization", ownerId: owner.id });
  assert.equal(calls[0].options.session, session); assert.deepEqual(calls[0].update, { $addToSet: { eventIds: eventId } });
  await assert.rejects(service.claimEventImages({ image: assetUrl("507f1f77bcf86cd799439099") }, owner, eventId, session), service.ImageOwnershipError);
  for (const changed of [assetUrl() + "?x=1", assetUrl().replace("/upload/", "/upload/w_100/"), assetUrl().replace("/events/", "/events%2f")]) await assert.rejects(service.claimEventImages({ image: changed }, owner, eventId, session), service.ImageOwnershipError);
  await service.claimEventImages({ image: "https://legacy.example/photo.jpg" }, owner, eventId, session);
});

test("new external covers are allowlisted and unchanged historical images remain editable", () => {
  for (const value of ["https://attacker.invalid/image.png", "http://images.unsplash.com/a.jpg", "https://user:password@images.unsplash.com/a.jpg", "https://images.unsplash.com:444/a.jpg", "https://res.cloudinary.com/demo/raw/upload/page.html"]) assert.equal(policy.allowedNewEventCover(value), false, value);
  const legacy = "https://legacy.example/photo.jpg";
  assert.equal(policy.allowedNewEventCover(legacy, legacy), true);
  for (const value of [assetUrl(), "/images/logo.png", "/invite-assets/elegant.jpg", "https://images.unsplash.com/photo-123?auto=format"]) assert.equal(policy.allowedNewEventCover(value), true, value);
});

test("image deletion requires committed deletion and receipt references; legacy and shared assets are retained", async () => {
  let credentials = 0, providerCalls = 0;
  const original = globalThis.fetch; globalThis.fetch = async () => { providerCalls++; return Response.json({ result: "ok" }); };
  try {
    const state = { live: true, shared: false, referenced: false, claimed: false };
    const deps = {
      "@/lib/admin-settings": { getCloudinaryCredentials: async () => { credentials++; return { cloudName: "fixture", apiKey: "key", apiSecret: "secret" }; } },
      "@/models/EventDB": { exists: async filter => filter._id ? state.live : state.shared },
      "@/models/GiftItemDB": { exists: async () => false },
      "@/models/ManagedImageDB": {
        findOneAndUpdate: filter => { assert.deepEqual(filter.eventIds.$in, [eventId]); return { lean: async () => state.referenced ? { _id: "receipt", eventIds: state.shared ? ["other"] : [] } : null }; },
        updateOne: async (filter, update) => { if (update.$set.state === "deleting") state.claimed = true; return { modifiedCount: 1 }; },
      },
    };
    const { deleteManagedCloudinaryImage } = await importSecurityModule("lib/cloudinary-assets.ts", deps);
    await deleteManagedCloudinaryImage("https://res.cloudinary.com/fixture/image/upload/conviteplus/events/12345678-abcd-4321-abcd-123456789012.jpg", [eventId]);
    await deleteManagedCloudinaryImage(assetUrl(), [eventId]); assert.equal(credentials, 0);
    state.live = false; await deleteManagedCloudinaryImage(assetUrl(), [eventId]); assert.equal(providerCalls, 0);
    state.referenced = true; state.shared = true; await deleteManagedCloudinaryImage(assetUrl(), [eventId]); assert.equal(providerCalls, 0);
    state.shared = false; await deleteManagedCloudinaryImage(assetUrl(), [eventId]); assert.equal(providerCalls, 1); assert.equal(state.claimed, true);
  } finally { globalThis.fetch = original; }
});

test("rich renderer rejects active format transformations and escapes hostile labels", async () => {
  const { safeRichImage, validateRichDocument } = await importSecurityModule("lib/rich-text/document.ts");
  const { renderRichHTML } = await importSecurityModule("lib/rich-text/html.ts");
  for (const tail of ["f_svg/file.jpg", "f_html/file.png", "l_fetch:abcd/file.png", "x.svg", "file.png?evil=1", "raw/file.html"]) assert.equal(safeRichImage("https://res.cloudinary.com/demo/image/upload/" + tail), null, tail);
  const doc = { type: "doc", content: [{ type: "image", attrs: { src: assetUrl(), alt: '\" onerror=\"alert(1)', title: "<svg onload=alert(1)>", onerror: "alert(1)", style: "position:fixed" } }] };
  const valid = validateRichDocument(doc); assert.equal(valid.content[0].attrs.onerror, undefined);
  const html = renderRichHTML(doc); assert.doesNotMatch(html, /<svg| onerror="alert\(1\)"/); assert.match(html, /&lt;svg/);
});
