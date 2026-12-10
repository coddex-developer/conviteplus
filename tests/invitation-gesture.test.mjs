import { test, expect } from "vitest";
import { pumpkinPosition, sliceHitsTarget } from "@/lib/invitation-gesture";

test("continuous gesture detects a slice crossing the target, not a tap or a near miss",()=>{
  expect(sliceHitsTarget({x:10,y:100},{x:200,y:100},{x:100,y:100},34)).toBe(true);
  expect(sliceHitsTarget({x:100,y:100},{x:102,y:100},{x:100,y:100},34)).toBe(false);
  expect(sliceHitsTarget({x:10,y:20},{x:200,y:20},{x:100,y:100},34)).toBe(false);
});
test("pumpkins enter from below, reach an accessible apex, alternate directions and support reduced motion",()=>{
  expect(pumpkinPosition(0,0).y).toBeGreaterThan(260);
  expect(pumpkinPosition(850,0).y).toBeLessThan(150);
  expect(pumpkinPosition(0,1).x).toBeGreaterThan(pumpkinPosition(0,0).x);
  expect(pumpkinPosition(100,2,true)).toEqual(pumpkinPosition(500,2,true));
});
