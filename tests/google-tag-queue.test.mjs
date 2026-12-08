import assert from "node:assert/strict";
import { test } from "vitest";
import * as queueModule from "@/lib/marketing/google-tag-queue";
test("gtag queue preserves the external command representation and order",()=>{
 const queue=[],gtag=queueModule.createGoogleTagQueue(queue);
 const defaultConsent={analytics_storage:"denied",ad_storage:"denied"};
 gtag("consent","default",defaultConsent);
 gtag("event","test",{send_to:"AW-123"});
 assert.equal(queue.length,2);
 for(const item of queue){assert.equal(Object.prototype.toString.call(item),"[object Arguments]");assert.equal(Array.isArray(item),false);}
 assert.deepEqual(Array.from(queue[0]),["consent","default",defaultConsent]);
 assert.deepEqual(Array.from(queue[1]),["event","test",{send_to:"AW-123"}]);
});
