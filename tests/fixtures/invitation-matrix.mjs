// Only deterministic, synthetic test fixtures. No application imports or writes.
import {readFileSync} from "node:fs";
const fixtures=JSON.parse(readFileSync("tests/fixtures/invitation-visual.json","utf8"));
export const effects=["none","confetti","hearts","petals","stars","fireworks","reveal","magic","premium-confetti","rising-hearts","rising-petals"];
export const openings=["none","envelope","magic","can","pumpkin","balloons","christmas-star"];
const models=[...fixtures.filter(f=>!f.state&&!f.design),{key:"boteco-brasileiro",template:"boteco-brasileiro",layout:"boteco",image:"/invite-assets/mesa.jpg"},{key:"noite-de-halloween",template:"noite-de-halloween",layout:"halloween",image:"/invite-assets/festa.jpg"},{key:"natal-encantado",template:"natal-encantado",layout:"christmas",image:"/invite-assets/natal.svg"},{key:"galinha-pintadinha-quintal",template:"galinha-pintadinha-quintal",layout:"nuvem",image:"/invite-assets/infantil/galinha-pintadinha-quintal.webp"},{key:"galinha-pintadinha-bolo",template:"galinha-pintadinha-bolo",layout:"festa",image:"/invite-assets/infantil/galinha-pintadinha-bolo.webp"}];
export const allMatrix=models.flatMap((f,mi)=>effects.flatMap((effect,ei)=>openings.map((opening,oi)=>({
 ...f,
 id:"65c000000000"+String(1+mi*effects.length*openings.length+ei*openings.length+oi).padStart(12,"0"),
 key:f.template+"-"+effect+"-"+opening,
 design:{effect,opening,...(f.template==="natal-encantado"?{backgroundMotion:"snow-gold"}:{})},
}))));
const pilotKeys=new Set(["onda-de-seda-none-none","retrato-em-arco-fireworks-envelope","aurora-de-cristal-magic-magic","boteco-brasileiro-confetti-can","noite-de-halloween-magic-pumpkin","poster-neon-confetti-balloons","natal-encantado-magic-christmas-star","natal-encantado-confetti-balloons","poster-neon-magic-christmas-star"]);
export function selectedMatrix(scope=process.env.CP_MATRIX_EFFECT??"pilot"){
 if(scope==="pilot")return allMatrix.filter(f=>pilotKeys.has(f.key));
 if(scope==="all")return allMatrix;
 if(!effects.includes(scope))throw Error("Invalid CP_MATRIX_EFFECT");
 return allMatrix.filter(f=>f.design.effect===scope);
}
