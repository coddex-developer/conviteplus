import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
const css=readFileSync(new URL("../app/globals.css",import.meta.url),"utf8");
const view=readFileSync(new URL("../components/invitation-view.tsx",import.meta.url),"utf8");
test("public invitation navbar stays in document flow without duplicate top offset",()=>{
 assert.match(css,/\.invitation-public-navbar\s*\{\s*position: sticky;/);
 assert.doesNotMatch(css,/padding:\s*calc\(4\.25rem\s*\+/);
 assert.match(view,/invitation-view--public/);
});
test("only the dashboard keeps the floating support spacer",()=>{
 assert.match(view,/dashboardMode && !openingVisible && <div aria-hidden="true" className="h-24 print:hidden"/);
 assert.match(view,/invitation-page__footer--support/);
});
test("invitation layout responds to available container width",()=>{
 assert.match(css,/@container invitation-page \(min-width:56rem\)/);
 assert.match(css,/@container invitation-editorial \(max-width:40rem\)/);
 assert.match(css,/dividido[^\n]+grid-template-columns:minmax\(0,1fr\)/);
});
