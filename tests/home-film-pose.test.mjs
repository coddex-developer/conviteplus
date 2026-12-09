import assert from "node:assert/strict";
import { test } from "vitest";
import { envelopePose } from "@/components/home/brand-film-scene.js";
test("the flap is fully open before the card starts rising",()=>{
  const start=envelopePose(0),open=envelopePose(.43),before=envelopePose(.46),out=envelopePose(.8);
  assert.equal(before.cardY,start.cardY);
  assert.equal(open.flap,before.flap);
  assert.ok(open.flap<-2.9);
  assert.ok(out.cardY-.69>.8);
  assert.equal(out.cardZ,start.cardZ);
  assert.ok(envelopePose(1).cardZ>out.cardZ);
});
test("scroll pose is deterministic, finite and clamped in both directions",()=>{
  for(let i=0;i<=100;i++){const p=i/100;assert.deepEqual(envelopePose(p),envelopePose(p));assert.ok(Object.values(envelopePose(p)).every(Number.isFinite));}
  assert.deepEqual(envelopePose(-1),envelopePose(0));
  assert.deepEqual(envelopePose(2),envelopePose(1));
});
