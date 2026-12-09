import { mkdir, writeFile } from "node:fs/promises";
import { scanApiRoutes, apiOpenApi } from "./lib/api-contract-inventory.mjs";
import { verifyOpenApiModules, writeOpenApiModules } from "./lib/openapi-modules.mjs";
export { inspectRoute } from "./lib/api-contract-inventory.mjs";
const routes = await scanApiRoutes(), operations = routes.flatMap(r => r.operations);
const report = {
 schemaVersion:2,total:routes.length,coveredFiles:routes.filter(r=>r.covered).length,
 declaredMethods:operations.length,coveredMethods:operations.filter(o=>o.covered).length,
 unhandled:routes.flatMap(r=>r.operations.filter(o=>!o.covered).map(o=>({route:r.route,method:o.method,problem:o.problem}))),routes,
};
await mkdir("test-results/api-inventory",{recursive:true});
await writeFile("test-results/api-inventory/inventory.json",JSON.stringify(report,null,2)+"\n");
const table=routes.flatMap(r=>r.operations.map(o=>`| ${o.method} ${r.route} | ${o.adapter??"missing"} | ${o.kind??"missing"}${o.role?": "+o.role:""} | ${o.origin??"missing"} | ${o.body??"missing"}${o.maxBytes?": "+o.maxBytes:""} | ${typeof o.rate==="object"?o.rate.limit+"/"+o.rate.seconds+"s":o.rate} |`)).join("\n");
await writeFile("test-results/api-inventory/inventory.md",`# Inventário por método\n\n${report.coveredFiles}/${report.total} arquivos; ${report.coveredMethods}/${report.declaredMethods} métodos declarados com política resolvida por AST. Esta é cobertura de contrato; testes exercitam autorização, regras e transações separadamente.\n\n| Método e rota | Adaptador | Acesso | Origem | Corpo (bytes) | Limite |\n|---|---|---|---|---|---|\n${table}\n`);
// CI retains a complete standalone document; versioned Path Items keep each Git blob bounded.
const spec=JSON.stringify(apiOpenApi(routes))+"\n";
await writeFile("test-results/api-inventory/openapi.json",spec);
console.log(JSON.stringify({total:report.total,coveredFiles:report.coveredFiles,declaredMethods:report.declaredMethods,coveredMethods:report.coveredMethods,unhandled:report.unhandled}));
if(report.total===0||report.declaredMethods===0||report.coveredFiles!==report.total||report.coveredMethods!==report.declaredMethods)throw Error("Every API file and exported method must have a complete contract");
// Compare the complete JSON representation, including every method and extension.
const document=JSON.parse(spec);
if(process.argv.includes("--write"))await writeOpenApiModules("docs",document);
await verifyOpenApiModules("docs",document);
