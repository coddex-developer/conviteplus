import assert from "node:assert/strict";
import {test} from "node:test";
import {percentile,summarize,classifyRejection,measureBurst,conflictDelta} from "./load/ticketing-gate.mjs";
test("nearest rank percentiles do not reorder input or invent empty results",()=>{
 const input=[100,1,10,5];
 assert.equal(percentile(input,50),5);
 assert.equal(percentile(input,95),100);
 assert.equal(percentile(input,99),100);
 assert.equal(percentile([],99),null);
 assert.deepEqual(input,[100,1,10,5]);
 assert.throws(()=>percentile([NaN],50),RangeError);
 assert.throws(()=>percentile([1],0),RangeError);
});
test("conflicts distinguish terminal errors from server retries",()=>{
 assert.equal(classifyRejection({code:112}),"writeConflict");
 assert.equal(classifyRejection({codeName:"WriteConflict"}),"writeConflict");
 assert.equal(classifyRejection({code:"LOT_UNAVAILABLE"}),"expectedRejection");
 assert.equal(classifyRejection({code:"FORBIDDEN"}),"unexpected");
 assert.deepEqual(conflictDelta(10,22,4),{serverWriteConflicts:12,conflictsPerAttempt:3});
 assert.deepEqual(conflictDelta(null,22,4),{serverWriteConflicts:null,conflictsPerAttempt:null});
 assert.deepEqual(conflictDelta(22,10,4),{serverWriteConflicts:null,conflictsPerAttempt:null});
 const result=summarize([{durationMs:1,outcome:"success"},{durationMs:2,outcome:"writeConflict"}]);
 assert.equal(result.terminalWriteConflictRate,0.5);
 assert.equal(result.p95Ms,2);
});
test("burst captures successes and rejections without leaking errors into metrics",async()=>{
 const {results,metrics}=await measureBurst([async()=>1,async()=>{throw Object.assign(new Error("fixture"),{code:"TICKET_ALREADY_USED"});}]);
 assert.equal(results[0].status,"fulfilled");
 assert.equal(results[1].status,"rejected");
 assert.equal(metrics.success,1);assert.equal(metrics.expectedRejection,1);
 assert.equal(metrics.unexpected,0);assert.equal(metrics.attempts,2);
 assert.ok(metrics.p99Ms>=0);
 assert.equal("reason" in metrics,false);
 await assert.rejects(measureBurst([]),RangeError);
 await assert.rejects(measureBurst(Array.from({length:65},()=>async()=>1)),RangeError);
});
