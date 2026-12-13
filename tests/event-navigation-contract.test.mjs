import { test } from "vitest";
import assert from "node:assert/strict";
import {existsSync} from "node:fs";
import {join} from "node:path";
import {eventDestinations,eventDestinationHref,candidateEventNavigation} from "../features/events/domain/event-navigation.mjs";

const id="65c000000000000000000001";
const base="/organizador/eventos/"+id;
const capabilities={viewPublishedInvitation:true,report:true,edit:true,guests:true,gifts:true,print:true,communication:true,broadcast:true,templates:true,manageTickets:true,checkIn:true};
const nav=options=>candidateEventNavigation({eventId:id,mode:"rsvp",authorized:true,capabilities,...options});
const ids=items=>items.map(item=>item.id);
test("all fifteen destinations are unique and point to existing pages",()=>{
 assert.equal(eventDestinations.length,15);
 assert.equal(new Set(eventDestinations.map(item=>item.id)).size,15);
 assert.equal(new Set(eventDestinations.map(item=>item.publicInvitation ? "public:"+item.id : item.suffix)).size,15);
 for(const destination of eventDestinations){
  if(destination.publicInvitation){
   assert.equal(eventDestinationHref(id,destination.id),"/convite/"+id);
   assert.ok(existsSync("app/convite/[id]/page.tsx"));
   continue;
  }
  assert.equal(eventDestinationHref(id,destination.id),base+(destination.suffix?"/"+destination.suffix:""));
  assert.ok(existsSync(join("app/organizador/(authenticated)/eventos/[id]",destination.suffix,"page.tsx")),destination.id);
 }
});
test("legacy redirect URL remains available but is not duplicated in menu",()=>{
 assert.equal(eventDestinationHref(id,"studioLegacy"),base+"/personalizar");
 assert.ok(!ids(nav()).includes("studioLegacy"));
 assert.equal(eventDestinationHref(id,"report"),base+"/relatorio");
 assert.ok(!ids(nav()).includes("report"));
 assert.ok(!ids(nav({mode:"ticket"})).includes("report"));
});
test("RSVP and ticket menus do not mix product-specific destinations",()=>{
 const rsvp=ids(nav()),ticket=ids(nav({mode:"ticket"}));
 for(const key of ["guests","responses","gifts","print","preview","templates"]){
  assert.ok(rsvp.includes(key),key);assert.ok(!ticket.includes(key),key);
 }
 for(const key of ["sales","participants","gate"]){
  assert.ok(ticket.includes(key),key);assert.ok(!rsvp.includes(key),key);
 }
});
test("unpublished RSVP events do not expose the public invitation",()=>{
 assert.ok(!ids(nav({capabilities:{...capabilities,viewPublishedInvitation:false}})).includes("preview"));
});
test("gate and owner capabilities are independent and default to denied",()=>{
 const gate=ids(nav({mode:"ticket",capabilities:{checkIn:true}}));
 assert.ok(gate.includes("gate"));assert.ok(!gate.includes("sales"));assert.ok(!gate.includes("participants"));
 const owner=ids(nav({mode:"ticket",capabilities:{manageTickets:true}}));
 assert.ok(owner.includes("sales"));assert.ok(owner.includes("participants"));assert.ok(!owner.includes("gate"));
 assert.deepEqual(ids(nav({mode:"ticket",capabilities:{}})),["overview"]);
});
test("unknown or unverified scope and invalid IDs fail closed",()=>{
 for(const options of [{authorized:false},{mode:"unknown"},{eventId:"../other"},{eventId:"invalid"},{authorized:"true"}])assert.deepEqual(nav(options),[]);
 assert.equal(eventDestinationHref(id,"unknown"),null);
 assert.equal(eventDestinationHref("bad","overview"),null);
 assert.deepEqual(ids(nav({mode:"ticket",capabilities:Object.create({manageTickets:true})})),["overview"]);
});
test("archived navigation exposes only the overview",()=>{
 assert.deepEqual(ids(nav({archived:true})),["overview"]);
 assert.deepEqual(ids(nav({archived:true,mode:"ticket"})),["overview"]);
 assert.deepEqual(ids(nav({archived:true,capabilities:{}})),["overview"]);
});
