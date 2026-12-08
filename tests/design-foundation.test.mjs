import {readFileSync} from "node:fs";
import {test,expect} from "vitest";
import {formatMoney,formatDate,formatDateTime} from "@/components/ui/foundation/format";
import {parseTheme,themeCookie} from "@/components/ui/foundation/theme";
import {statusMap,statusPresentation} from "@/components/ui/foundation/status-map";
const css=readFileSync("components/ui/foundation/foundation.css","utf8");
const pairs=[["ink","canvas",4.5],["ink","surface",4.5],["ink-muted","canvas",4.5],["ink-muted","surface",4.5],["ink-muted","surface-muted",4.5],["brand-fg","brand",4.5],["brand-fg","brand-strong",4.5],["brand-ink","brand-soft",4.5],["accent-fg","accent",4.5],["accent-ink","accent-soft",4.5],["success-ink","success-soft",4.5],["warning-ink","warning-soft",4.5],["danger-ink","danger-soft",4.5],["info-ink","info-soft",4.5],["ring","canvas",3],["ring","surface",3],["ring","surface-muted",3],["line-strong","canvas",3],["line-strong","surface",3],["line-strong","surface-muted",3],["success","surface",3],["warning","surface",3],["danger","surface",3],["info","surface",3],["brand","surface",3],["accent","surface",3]];
const lum=h=>{const a=h.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*a[0]+.7152*a[1]+.0722*a[2]};
for(const [name,selector] of [["light",".cp-foundation-scope {"],["dark",'.cp-foundation-scope[data-theme="dark"] {']]){
 test(name+" semantic token contrast meets declared WCAG AA thresholds",()=>{
  const block=css.split(selector)[1].split("}")[0];
  const p=Object.fromEntries([...block.matchAll(/--app-([a-z-]+): (#[0-9a-f]{6});/g)].map(m=>[m[1],m[2]]));
  for(const [fg,bg,required] of pairs){
   expect(p[fg],fg).toBeDefined();expect(p[bg],bg).toBeDefined();
   const a=lum(p[fg]),b=lum(p[bg]);
   expect((Math.max(a,b)+.05)/(Math.min(a,b)+.05),fg+" on "+bg).toBeGreaterThanOrEqual(required);
  }
 });
}
test("status map has explicit unknown fallback and non-color text",()=>{
 for(const [domain,map] of Object.entries(statusMap))for(const [state,value] of Object.entries(map)){
  expect(statusPresentation(domain,state)).toEqual(value);
  expect(value[1].length).toBeGreaterThan(0);
 }
 expect(statusPresentation("order","future_state")).toEqual(["neutral","Estado desconhecido"]);
 expect(statusPresentation("order","__proto__")).toEqual(["neutral","Estado desconhecido"]);
});

test("theme preference validates untrusted values and limits its cookie to catalog",()=>{
 for(const v of ["light","dark","system"])expect(parseTheme(v)).toBe(v);
 for(const v of [null,undefined,"dark; Path=/","unknown",{},42])expect(parseTheme(v)).toBe("system");
 expect(themeCookie("dark",true)).toBe("cp_ui_catalog_theme=dark; Path=/dev/ui; Max-Age=31536000; SameSite=Lax; Secure");
 expect(themeCookie("system",false)).not.toContain("Secure");
});

test("formatters preserve centavos, calendar dates and São Paulo timezone",()=>{
 expect(formatMoney(12500).replace(/\s/g," ")).toBe("R$ 125,00");
 expect(formatMoney(NaN)).toBe("—");
 expect(formatDate("2030-06-12")).toBe("12/06/2030");
 expect(formatDate("2030-02-30")).toBe("—");
 expect(formatDateTime("2030-06-12T19:00:00Z")).toContain("16:00");
 expect(formatDateTime("2030-06-12T19:00:00")).toBe("—");
});
