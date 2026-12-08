import assert from "node:assert/strict";
import { test } from "node:test";
import { paginationIndexes, inspectPaginationIndexes, applyPaginationIndexes } from "../scripts/migrate-api-pagination-indexes.mjs";

function database(initial = {}) {
  const stored = new Map(Object.entries(initial)), created = [];
  return { created, stored, collection(name) { return {
    indexes: async () => stored.get(name) ?? [],
    createIndex: async (key, options) => { created.push({ collection: name, key, ...options }); stored.set(name, [...stored.get(name) ?? [], { key, ...options }]); },
  }; } };
}
test("pagination index review is read-only, application is additive and reruns are idempotent", async () => {
  const db = database();
  const plan = await inspectPaginationIndexes(db);
  assert.equal(plan.length, 2); assert.ok(plan.every(index => !index.present)); assert.equal(db.created.length, 0);
  assert.ok((await applyPaginationIndexes(db)).every(index => index.present));
  assert.equal(db.created.length, 2);
  await applyPaginationIndexes(db); assert.equal(db.created.length, 2);
  assert.deepEqual(db.created.map(row => row.key), paginationIndexes.map(row => row.key));
});
test("conflicting named index aborts all writes and equivalent differently named indexes are preserved", async () => {
  const [first, second] = paginationIndexes;
  const conflict = database({ [second.collection]: [{ name: second.name, key: { accountId: 1 } }] });
  await assert.rejects(applyPaginationIndexes(conflict), /Conflicting pagination index/); assert.equal(conflict.created.length, 0);
  const equivalent = database({ [first.collection]: [{ name: "existing_reviewed_index", key: first.key }] });
  await applyPaginationIndexes(equivalent);
  assert.equal(equivalent.created.length, 1); assert.equal(equivalent.created[0].collection, second.collection);
  assert.equal(equivalent.stored.get(first.collection)[0].name, "existing_reviewed_index");
});
