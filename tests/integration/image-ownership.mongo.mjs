import assert from "node:assert/strict";
import { test } from "node:test";
import mongoose from "mongoose";
import { loadImageSource } from "../helpers/security-images.mjs";

const Images = loadImageSource("models/ManagedImageDB.ts").default;
const { claimEventImages, ImageOwnershipError } = loadImageSource("lib/managed-event-images.ts", { "@/models/ManagedImageDB": Images });

test("image ownership integration loads real models without connecting or contacting providers", () => {
  assert.equal(mongoose.connection.readyState, 0);
  assert.equal(typeof claimEventImages, "function");
});

test("Mongo replica set: image receipts isolate organizations, deduplicate references and roll back with events", { timeout: 120000 }, async () => {
  const uri = process.env.TICKETING_CI_MONGO_URI;
  assert.ok(uri, "Set TICKETING_CI_MONGO_URI to a disposable localhost replica set");
  const target = new URL(uri);
  assert.equal(target.protocol, "mongodb:"); assert.equal(target.hostname, "127.0.0.1");
  assert.equal(target.port, "27017"); assert.equal(target.username, ""); assert.equal(target.password, "");
  assert.equal(target.pathname, "/"); assert.equal(target.searchParams.get("replicaSet"), "rs0");
  for (const key of target.searchParams.keys()) assert.ok(["replicaSet", "directConnection"].includes(key));
  await mongoose.connect(uri, { dbName: "image_security_ci_" + new mongoose.Types.ObjectId(), serverSelectionTimeoutMS: 10000 });
  const ownerId = new mongoose.Types.ObjectId(), otherOwner = new mongoose.Types.ObjectId();
  const owner = { type: "organization", id: String(ownerId) }, eventId = String(new mongoose.Types.ObjectId());
  const publicId = "conviteplus/events/organization/" + owner.id + "/cover/12345678-abcd-4321-abcd-123456789012";
  const url = "https://res.cloudinary.com/fixture/image/upload/v123/" + publicId + ".png";
  const transact = async work => { const session = await mongoose.startSession(); try { return await session.withTransaction(() => work(session)); } finally { await session.endSession(); } };
  try {
    await Images.createCollection(); await Images.init();
    const receipt = await Images.create({ cloudName: "fixture", publicId, url, ownerType: "organization", ownerId, kind: "cover", bytes: 1024, state: "active", eventIds: [] });
    await Promise.all(Array.from({ length: 6 }, () => transact(session => claimEventImages({ image: url }, owner, eventId, session))));
    assert.deepEqual((await Images.findById(receipt._id).lean()).eventIds.map(String), [eventId]);
    await assert.rejects(transact(session => claimEventImages({ image: url }, { type: "organization", id: String(otherOwner) }, String(new mongoose.Types.ObjectId()), session)), ImageOwnershipError);
    assert.equal((await Images.findById(receipt._id).lean()).eventIds.length, 1);
    const rollbackId = new mongoose.Types.ObjectId();
    await assert.rejects(transact(async session => {
      await claimEventImages({ image: url }, owner, String(rollbackId), session);
      await mongoose.connection.collection("synthetic_event").insertOne({ _id: rollbackId, image: url }, { session });
      throw new Error("synthetic audit rollback");
    }), /synthetic audit rollback/);
    assert.equal(await mongoose.connection.collection("synthetic_event").countDocuments({ _id: rollbackId }), 0);
    assert.deepEqual((await Images.findById(receipt._id).lean()).eventIds.map(String), [eventId]);

    // Cleanup cannot reserve an asset once a committed event references it.
    assert.equal((await Images.updateOne({ _id: receipt._id, state: "active", eventIds: { $size: 0 } }, { $set: { state: "deleting" } })).modifiedCount, 0);
    await Images.updateOne({ _id: receipt._id }, { $set: { eventIds: [], state: "deleting" } });
    await assert.rejects(transact(session => claimEventImages({ image: url }, owner, eventId, session)), ImageOwnershipError);
    assert.equal((await Images.findById(receipt._id).lean()).state, "deleting");
    assert.equal((await Images.findById(receipt._id).lean()).eventIds.length, 0);
  } finally {
    await mongoose.connection.dropDatabase(); await mongoose.disconnect();
  }
});
