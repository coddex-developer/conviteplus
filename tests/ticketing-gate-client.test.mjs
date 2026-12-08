import { test } from "vitest";
import assert from "node:assert/strict";
import * as m from "@/lib/ticketing/gate-client";
test("gate accepts only a confirmed response",()=>{const row={code:"CHECK_IN_APPROVED",id:"507f1f77bcf86cd799439011",checkedInAt:"2026-12-07T00:00:00Z"};assert.equal(m.isApprovedCheckIn(true,row),true);assert.equal(m.isApprovedCheckIn(false,row),false);assert.equal(m.isApprovedCheckIn(true,{...row,id:"fake"}),false);assert.equal(m.isApprovedCheckIn(true,{...row,checkedInAt:"bad"}),false);});
test("continuous scan suppresses repeated frames",()=>{const latch=m.createScanLatch();assert.equal(latch.accept("a"),true);assert.equal(latch.accept("a"),false);latch.accept(null);latch.accept(null);assert.equal(latch.accept("a"),false);for(let i=0;i<3;i++)latch.accept(null);assert.equal(latch.accept("a"),true);assert.equal(latch.accept("b"),true);});
