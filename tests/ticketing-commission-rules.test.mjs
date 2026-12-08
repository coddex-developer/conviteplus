import { test } from "vitest";
import assert from "node:assert/strict";
import * as m from "@/lib/ticketing/commission-rules";
test("commission is integer cents and free tickets never incur a fee",()=>{assert.deepEqual(m.calculateTicketCommission([{unitPriceCents:1999,quantity:3},{unitPriceCents:0,quantity:1}],{bps:500,minimumPerPaidTicketCents:100}),{grossCents:5997,feeCents:300});assert.deepEqual(m.calculateTicketCommission([{unitPriceCents:0,quantity:3}],{bps:500,minimumPerPaidTicketCents:100}),{grossCents:0,feeCents:0});assert.throws(()=>m.calculateTicketCommission([{unitPriceCents:100,quantity:1}],{bps:10001,minimumPerPaidTicketCents:0}));});
