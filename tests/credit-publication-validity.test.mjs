import assert from "node:assert/strict";
import { test } from "vitest";
import { creditPublicationExpiry, creditPublicationWithinValidity } from "@/lib/credit-publication-validity";
test("new credit publication expires at the exact instant after 30 days",()=>{
  const start=new Date("2026-12-13T18:00:00.000Z");
  const end=creditPublicationExpiry(start);
  assert.equal(end.toISOString(),"2027-01-12T18:00:00.000Z");
  assert.equal(creditPublicationWithinValidity(end,end.getTime()-1),true);
  assert.equal(creditPublicationWithinValidity(end,end.getTime()),false);
  assert.equal(creditPublicationWithinValidity(end,end.getTime()+1),false);
  assert.equal(creditPublicationWithinValidity(null,end.getTime()),true);
  assert.equal(creditPublicationWithinValidity("invalid",end.getTime()),false);
});
