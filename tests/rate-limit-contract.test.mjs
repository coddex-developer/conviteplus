import { test } from "vitest";
import assert from "node:assert/strict";
import {rateBucket,consumeRateLimit} from "../shared/http/rate-limit-core.mjs";

test("rate buckets separate subject, action, window and time; hide subject",()=>{
 const base=rateBucket("admin:help","private-subject",60,60000);
 assert.equal(base.id,rateBucket("admin:help","private-subject",60,119999).id);
 assert.notEqual(base.id,rateBucket("admin:help","private-subject",60,120000).id);
 assert.notEqual(base.id,rateBucket("other","private-subject",60,60000).id);
 assert.notEqual(base.id,rateBucket("admin:help","other",60,60000).id);
 assert.notEqual(base.id,rateBucket("admin:help","private-subject",30,60000).id);
 assert.ok(!base.id.includes("private-subject"));
 assert.equal(base.expiresAt.getTime(),180000);
});
test("counter stops at configured limit and fails closed on unavailable storage",async()=>{
 const counts=new Map();
 const store={async increment(id){const count=(counts.get(id)??0)+1;counts.set(id,count);return count;}};
 const options={action:"admin:help",subject:"actor",limit:2,windowSeconds:60,now:60000};
 assert.equal(await consumeRateLimit(store,options),true);
 assert.equal(await consumeRateLimit(store,options),true);
 assert.equal(await consumeRateLimit(store,options),false);
 assert.equal(await consumeRateLimit(store,{...options,now:120000}),true);
 assert.equal(await consumeRateLimit({increment:async()=>{throw Error("db unavailable");}},options),false);
 assert.equal(await consumeRateLimit({increment:async()=>0},options),false);
});
test("invalid rate limit configuration fails rather than allowing traffic",async()=>{
 assert.throws(()=>rateBucket("invalid action","actor",60,0),TypeError);
 await assert.rejects(consumeRateLimit({}, {action:"valid",subject:"actor",limit:0,windowSeconds:60}),TypeError);
});
