import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "vitest";
const manifest=JSON.parse(readFileSync(new URL("../docs/audit/css-modules-preservation.json",import.meta.url),"utf8"));
const css=manifest.modules.map(path=>readFileSync(new URL("../"+path,import.meta.url),"utf8")).join("");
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

test("cover width is explicit independently of aspect ratio and capped height",()=>{
 const art=css.match(/\.invitation-appearance__art\s*\{([^}]+)\}/)?.[1]??"";
 assert.match(art,/\bwidth:\s*100%;/);
 assert.match(art,/\bmin-width:\s*0;/);
 assert.match(art,/\bmargin-inline:\s*auto;/);
 const image=css.match(/\.invitation-appearance__image\s*\{([^}]+)\}/)?.[1]??"";
 assert.match(image,/\bwidth:\s*100%;/);
 assert.match(image,/\bheight:\s*100%;/);
 assert.match(image,/background-size:\s*cover;/);
 assert.match(css,/data-invitation-layout="carta"\] \.invitation-appearance__art\s*\{\s*width:72%; margin:1rem auto 0;/);
});
