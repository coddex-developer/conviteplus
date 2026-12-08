import {test,expect} from "vitest";
import {inspectFormSource} from "../scripts/audit-form-controls.mjs";
test("form inventory recognizes native date controls and browser alerts but not app confirmation methods",()=>{
 const items=inspectFormSource("app/demo/page.tsx",[
  'const demo=()=>{ window.confirm("Continuar?"); alert("Falha"); app.confirm("x"); };',
  'const view=<><Input type="date"/><input type={"time"}/><input type="file"/><input type="hidden"/><AppTextarea/><AppCalendar/></>;',
 ].join("\n"));
 expect(items.filter(x=>x.kind==="browser-alert").map(x=>x.detail)).toEqual(["confirm","alert"]);
 expect(items.filter(x=>x.kind==="native-date-time").map(x=>x.detail)).toEqual(["date","time"]);
 expect(items.filter(x=>x.kind==="file-input")).toHaveLength(1);
 expect(items.filter(x=>x.kind==="raw-control").some(x=>x.detail.includes("hidden"))).toBe(false);
 expect(items.filter(x=>x.kind==="form-component").map(x=>x.detail)).toEqual(["Input","AppTextarea","AppCalendar"]);
});
