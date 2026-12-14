import {test,expect} from "vitest";
import {inspectFormSource,inventory,forbiddenNativeDateTime} from "../scripts/audit-form-controls.mjs";
test("form inventory recognizes native date controls and browser alerts but not app confirmation methods",()=>{
 const items=inspectFormSource("app/demo/page.tsx",[
  'const demo=()=>{ window.confirm("Continuar?"); alert("Falha"); app.confirm("x"); };',
  'const view=<><Input type="date"/><input type={"time"}/><input type="file"/><input type="hidden"/><AppTextarea/><AppCalendar/></>;',
 ].join("\n"));
 expect(items.filter(x=>x.kind==="browser-alert").map(x=>x.detail)).toEqual(["confirm","alert"]);
 expect(items.filter(x=>x.kind==="native-date-time").map(x=>x.detail)).toEqual(["date","time"]);
 expect(items.filter(x=>x.kind==="file-input")).toHaveLength(1);
 expect(items.filter(x=>x.kind==="raw-control").some(x=>x.detail.includes("hidden"))).toBe(true);
 expect(items.filter(x=>x.kind==="form-component").map(x=>x.detail)).toEqual(["Input","AppTextarea","AppCalendar"]);
});

test("raw button and hidden input are never exempt from the inventory",()=>{
 const findings=inspectFormSource("components/demo.tsx",'<><button>Save</button><input type="hidden"/><ControlInput/><ControlSelect/><InvitationButton/></>');
 expect(findings.filter(item=>item.kind==="raw-control").map(item=>item.detail)).toEqual(["button","input:hidden"]);
 expect(findings.filter(item=>item.kind==="protected-invitation-control")).toHaveLength(1);
});
test("repository contains zero raw controls outside components/ui and no native alerts or unapproved native date/time inputs",async()=>{
 const result=await inventory(process.cwd());
 expect(result.rawOutsideUi).toEqual([]);
 expect(result.counts["browser-alert"]??0).toBe(0);
 expect(result.files.flatMap(file=>file.findings.filter(finding=>forbiddenNativeDateTime(file.path,finding)))).toEqual([]);
 expect(result.files.flatMap(file=>file.findings.filter(finding=>finding.kind==="native-date-time").map(finding=>[file.path,finding.detail]))).toEqual([["components/ui/time-picker.tsx","time"]]);
});

test("ESLint rejects raw controls in screens and permits their implementation inside UI",async()=>{
 const {ESLint}=await import("eslint");
 const lint=new ESLint();
 const source='export default function Example(){return <><button>Save</button><input type="hidden"/><select/><textarea/></>;}';
 const [screen]=await lint.lintText(source,{filePath:"components/control-regression-fixture.tsx"});
 expect(screen.messages.filter(message=>message.ruleId==="no-restricted-syntax")).toHaveLength(4);
 const [primitive]=await lint.lintText(source,{filePath:"components/ui/control-regression-fixture.tsx"});
 expect(primitive.messages.filter(message=>message.ruleId==="no-restricted-syntax")).toEqual([]);
});
