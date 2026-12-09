import { test, expect } from "vitest";
import { adminDetailHref, adminListReturn, queueCountLabel, selectAdminQueues } from "../features/platform/admin-navigation";
import { ticketActivationBlock } from "../features/platform/ticket-settings-dependencies";
import { importSecurityModule } from "./helpers/security-module-vitest.mjs";

test("account detail restores the directory filters without permitting an external or unrelated return", () => {
  const base = "/admin/organizadores";
  const original = base + "?busca=Jo%C3%A3o&status=suspenso&verificacao=pendente&pagina=3";
  const detail = new URL(adminDetailHref(base, "650000000000000000000006", original), "https://admin.invalid");
  expect(adminListReturn(detail.searchParams.get("retorno"), base)).toBe(original);
  for (const unsafe of ["https://other.invalid/admin/organizadores", "//other.invalid/admin/organizadores", "/admin/organizadores/../pagamentos", "/admin/organizadores/outro", "/admin/organizadores\\@other.invalid", "javascript:alert(1)", [original]]) expect(adminListReturn(unsafe, base)).toBe(base);
  expect(adminListReturn(base + "?token=secret&busca=Ana", base)).toBe(base + "?busca=Ana");
});

test("triage keeps unavailable sources visible and does not combine overlapping counts", () => {
  const rows = [{id:"a",area:"financeiro",count:5,limited:false}, {id:"b",area:"financeiro",count:null,limited:false}, {id:"c",area:"comunicacao",count:0,limited:false}];
  expect(selectAdminQueues(rows).map(row=>row.id)).toEqual(["a","b"]);
  expect(selectAdminQueues(rows,"comunicacao","todas").map(row=>row.id)).toEqual(["c"]);
  expect(queueCountLabel(rows[1])).toBe("Consulta indisponível");
  expect(queueCountLabel({count:1000,limited:true})).toBe("1.000+");
  expect(queueCountLabel(rows[2])).toBe("0");
});

test("ticket activation explains existing environment and marketplace guards, while deactivation stays possible", () => {
  const settings = {isolated:false,environment:"preview",liveReady:false,marketplaceReady:false};
  expect(ticketActivationBlock("TICKETING_COUPONS_TEST_ENABLED",true,settings)).toMatch(/isolado/);
  expect(ticketActivationBlock("TICKETING_COUPONS_TEST_ENABLED",false,settings)).toBeNull();
  expect(ticketActivationBlock("TICKETING_MARKETPLACE_PRODUCTION_ENABLED",true,settings)).toMatch(/produção/);
  expect(ticketActivationBlock("TICKETING_MARKETPLACE_PRODUCTION_ENABLED",false,settings)).toBeNull();
  expect(ticketActivationBlock("TICKETING_SALES_PAUSED",false,settings)).toMatch(/Marketplace/);
  expect(ticketActivationBlock("TICKETING_SALES_PAUSED",true,settings)).toBeNull();
  expect(ticketActivationBlock("TICKETING_SALES_PAUSED",false,{...settings,marketplaceReady:true})).toBeNull();
  expect(ticketActivationBlock("TICKETING_MARKETPLACE_PRODUCTION_ENABLED",true,{...settings,environment:"production",liveReady:true})).toBeNull();
});

async function queueModule({failed=false,mode="test",connectionFailure=false}={}) {
  const calls=[];
  const models=["CheckoutChargeDB","CheckoutOrderDB","EventTicketOrderDB","NotificationOutboxDB","SupportTicketDB","TicketMailDB"];
  const dependencies={"@/lib/mongodb":async()=>{if(connectionFailure)throw Error("offline");},"@/lib/ticketing/marketplace-mode":{ticketMarketplaceMode:()=>mode}};
  for(const name of models) dependencies["@/models/"+name]={countDocuments(filter){const call={name,filter};calls.push(call);return {limit(value){call.limit=value;return {async maxTimeMS(value){call.timeout=value;if(failed&&name==="SupportTicketDB")throw Error("timeout");return name==="CheckoutChargeDB"?1001:2;}};}};}};
  const service=await importSecurityModule("features/platform/server/admin-work-queue.ts",dependencies);
  return {calls,read:service.getAdminWorkQueue};
}

test("real queue service caps each query and keeps production payments separate from test tickets", async () => {
  const {calls,read}=await queueModule();const rows=await read();
  expect(rows).toHaveLength(9);
  expect(rows.find(row=>row.id==="mediation")).toMatchObject({count:1000,limited:true,environment:"production"});
  expect(rows.find(row=>row.id==="refunds")).toMatchObject({environment:"test",href:"/admin/ingressos?fila=reembolsos#pedidos"});
  expect(calls.every(call=>call.limit===1001&&call.timeout===2500)).toBe(true);
  expect(calls.filter(call=>["CheckoutChargeDB","CheckoutOrderDB","NotificationOutboxDB"].includes(call.name)).every(call=>call.filter.mode==="production")).toBe(true);
  expect(calls.filter(call=>call.name==="EventTicketOrderDB").every(call=>call.filter.mode==="test")).toBe(true);
});

test("one failed queue remains unknown without hiding healthy queues", async () => {
  const {read}=await queueModule({failed:true});const rows=await read();
  expect(rows.find(row=>row.id==="support").count).toBeNull();
  expect(rows.find(row=>row.id==="orders").count).toBe(2);
});

test("missing ticket environment never queries orders with a null mode, and connection failure never becomes zero", async () => {
  const {read,calls}=await queueModule({mode:null});const rows=await read();
  expect(calls.some(call=>call.name==="EventTicketOrderDB")).toBe(false);
  expect(rows.find(row=>row.id==="refunds")).toMatchObject({count:null,limited:false});
  const offline=await queueModule({connectionFailure:true});
  expect((await offline.read()).every(row=>row.count===null)).toBe(true);
  expect(offline.calls).toHaveLength(0);
});
