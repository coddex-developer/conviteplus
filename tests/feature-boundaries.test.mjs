import { test } from "vitest";
import assert from "node:assert/strict";
import {auditBoundaries,boundaryViolation,importSpecifiers} from "../scripts/audit-feature-boundaries.mjs";
import { ESLint } from "eslint";

test("domain rejects framework, persistence and UI dependencies",()=>{
 const file="features/events/domain/navigation.ts";
 for(const spec of ["next/navigation","mongoose","mongodb","react","@/models/EventDB","@/lib/organizer-page","../server/queries","../ui/menu"])assert.ok(boundaryViolation(file,spec),spec);
 for(const spec of ["./types","@/shared/lib/format","zod"])assert.equal(boundaryViolation(file,spec),null,spec);
});
test("feature boundaries require public entry points and reject shared-to-feature dependencies",()=>{
 assert.ok(boundaryViolation("features/events/ui/menu.tsx","@/features/billing/server/private"));
 assert.ok(boundaryViolation("features/events/ui/menu.tsx","../server/private"));
 assert.ok(boundaryViolation("features/events/ui/menu.tsx","@/models/EventDB"));
 for(const spec of ["@/features/events", "@/features/events/index.ts", "../../features/events"])assert.ok(boundaryViolation("shared/lib/format.ts",spec),spec);
 assert.equal(boundaryViolation("features/events/ui/menu.tsx","@/features/billing"),null);
 assert.equal(boundaryViolation("features/events/ui/menu.tsx","@/features/billing/index.ts"),null);
});
test("scanner sees imports, exports and literal dynamic imports",()=>{
 assert.deepEqual(importSpecifiers("sample.ts",`
 import type {A} from "./a";
 export {B} from "./b";
 const c=import("./c");
 const d=require("./d");
 // import "./comment";
 `),["./a","./b","./c","./d"]);
});
test("new feature and shared modules obey incremental boundaries",async()=>{
 assert.deepEqual(await auditBoundaries(),[]);
});
test("ESLint enforces the same boundaries for import, export and dynamic import",async()=>{
 const eslint=new ESLint();
 for(const [filePath,source] of [
  ["features/events/domain/example.ts",'import "mongoose";'],
  ["features/events/ui/example.ts",'export { default } from "../server/queries";'],
  ["shared/lib/example.ts",'void import("@/features/events");'],
 ]){
  const [result]=await eslint.lintText(source,{filePath});
  assert.ok(result.messages.some(message=>message.ruleId==="architecture/imports"),filePath);
 }
});
