import { test } from "vitest";
import assert from "node:assert/strict";
import { offerBenefits } from "../lib/billing/offer-benefits";
import { eventVisibleNavigation } from "../features/events/domain/event-visible-navigation";

test("monthly benefits reflect real capacity and no fictitious renewal feature", () => {
  assert.deepEqual(offerBenefits({maxActiveEvents:null,peoplePerEvent:100},true),["Eventos ativos ilimitados","Até 100 pessoas por evento"]);
  assert.deepEqual(offerBenefits({maxActiveEvents:1,peoplePerEvent:1},true),["Até 1 evento ativo ao mesmo tempo","Até 1 pessoa por evento"]);
});
test("credits reflect real package size and never claim a monthly entitlement", () => {
  assert.deepEqual(offerBenefits({maxActiveEvents:5,peoplePerEvent:80},false),["5 créditos de publicação","Até 80 pessoas por evento","Créditos sem prazo de validade","Publicação sem prazo financeiro de validade"]);
});
test("missing legacy capacities are not shown as undefined or invented", () => {
  assert.deepEqual(offerBenefits({},true),[]);
});
const links = ["overview","report","edit","preview","guests","responses","gifts","print","emailHistory"].map(id=>({id,label:id}));
test("overview hides redundant routes but retains distinct features and request processing",()=>{
  const menu=eventVisibleNavigation(links,"overview");
  assert.deepEqual(menu.map(x=>x.id),["overview","report","responses","gifts","emailHistory"]);
  assert.equal(menu.find(x=>x.id==="responses")?.label,"Pedidos de participação");
  assert.ok(eventVisibleNavigation(links,"guests").some(x=>x.id==="guests"));
  assert.equal(links.length,9);
});
test("ticket-specific and archived links are not removed or invented",()=>{
  const ticket=["overview","edit","report","sales","participants","gate"].map(id=>({id,label:id}));
  assert.deepEqual(eventVisibleNavigation(ticket,"overview"),ticket);
  assert.deepEqual(eventVisibleNavigation([{id:"overview",label:"Visão geral"}]),[{id:"overview",label:"Visão geral"}]);
});
