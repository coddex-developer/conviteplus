import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import ts from "typescript";
const require = createRequire(import.meta.url);
const source = readFileSync(new URL("../lib/invitation-design.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
const richSource=readFileSync(new URL("../lib/rich-text/document.ts",import.meta.url),"utf8");
const richModule={exports:{}};Function("require","module","exports",ts.transpileModule(richSource,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(require,richModule,richModule.exports);
const mod = { exports: {} }; Function("require","module","exports",outputText)(name=>name==="@/lib/rich-text/document"?richModule.exports:require(name),mod,mod.exports);
const d = mod.exports;
test("old invitations retain defaults and round-trip visual options", () => {
  const legacy = d.invitationDesignForClient({ template:"onda-de-seda" });
  assert.equal(legacy.titleFont,"model"); assert.equal(legacy.dateDisplay,"date"); assert.equal(legacy.opening,"none");
  const updated = {...legacy,titleFont:"dancing",bodyFont:"lora",dateDisplay:"both",opening:"envelope",fireworksColor:"gold",effect:"magic",colors:{background:"#101010",card:"#202020",text:"#eeeeee",button:"#ffcc00"}};
  assert.deepEqual(d.invitationDesignForClient(JSON.parse(JSON.stringify(updated))),updated);
  assert.equal(d.invitationDesignSchema.safeParse({...updated,titleFont:"url(bad)"}).success,false);
});
test("all catalog templates and palettes validate; accent ink stays readable", () => {
  for(const t of d.INVITATION_TEMPLATE_CATALOG) {
    assert.equal(d.invitationDesignSchema.safeParse(d.designForTemplate(d.DEFAULT_INVITATION_DESIGN,t.id)).success,true);
  }
  for(const colors of Object.values(d.INVITATION_PALETTES)) assert.ok(d.invitationContrastRatio(d.invitationReadableInk(colors.button),colors.button)>=4.5);
});
