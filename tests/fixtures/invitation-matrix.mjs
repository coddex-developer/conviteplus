// Only deterministic, synthetic test fixtures. No application imports or writes.
import {readFileSync} from "node:fs";
const fixtures=JSON.parse(readFileSync(new URL("./invitation-visual.json",import.meta.url),"utf8"));
export const effects=["none","confetti","hearts","petals","stars","fireworks","reveal","magic","premium-confetti","rising-hearts","rising-petals"];
export const openings=["none","envelope","magic"];
const models=fixtures.filter(f=>!f.state&&!f.design);
export const allMatrix=models.flatMap((f,mi)=>effects.flatMap((effect,ei)=>openings.map((opening,oi)=>({
 ...f,
 id:"65c000000000"+String(1+mi*effects.length*openings.length+ei*openings.length+oi).padStart(12,"0"),
 key:f.template+"-"+effect+"-"+opening,
 design:{effect,opening},
}))));
const pilotKeys=new Set(["onda-de-seda-none-none","retrato-em-arco-fireworks-envelope","aurora-de-cristal-magic-magic"]);
export function selectedMatrix(scope=process.env.CP_MATRIX_EFFECT??"pilot"){
 if(scope==="pilot")return allMatrix.filter(f=>pilotKeys.has(f.key));
 if(scope==="all")return allMatrix;
 if(!effects.includes(scope))throw Error("Invalid CP_MATRIX_EFFECT");
 return allMatrix.filter(f=>f.design.effect===scope);
}
