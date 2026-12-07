import {test,expect} from "@playwright/test";
test("persistent drafts are isolated by owner, validate data and prevent stale updates",async({playwright})=>{
 const baseURL="http://127.0.0.1:3100",url="/api/organizador/ticket-draft";
 const context=(letter:string)=>playwright.request.newContext({baseURL,extraHTTPHeaders:{Cookie:"conviteplus_organizer_session="+letter.repeat(43),Origin:baseURL}});
 const owner=await context("A"),other=await context("B"),manager=await context("C");
 const fields={eventName:"Evento de CI",ticketCategory:"Cursos",ticketAgeRating:"",dateOfEvent:"",timeOfEvent:"",endsAt:"",addressOfEvent:"",city:"",state:"",locationUrl:"",ticketDescription:"Rascunho privado"};
 try{
  const initial=await owner.get(url);expect(initial.status()).toBe(200);
  const existing=(await initial.json()).draft;
  if(existing)expect((await owner.delete(url,{data:{revision:existing.revision}})).status()).toBe(200);
  expect((await manager.get(url)).status()).toBe(403);
  expect((await manager.put(url,{data:{revision:null,fields}})).status()).toBe(403);
  const invalid=await owner.put(url,{data:{revision:null,fields:{...fields,eventName:{$ne:null}}}});expect(invalid.status()).toBe(400);
  const saved=await owner.put(url,{data:{revision:null,fields}});expect(saved.status()).toBe(200);
  const {revision}=await saved.json();
  expect((await (await owner.get(url)).json()).draft.fields).toEqual(fields);
  expect((await (await other.get(url)).json()).draft).toBeNull();
  expect((await other.delete(url,{data:{revision}})).status()).toBe(409);
  expect((await owner.put(url,{data:{revision:null,fields}})).status()).toBe(409);
  const updated=await owner.put(url,{data:{revision,fields:{...fields,eventName:"Atualizado"}}});expect(updated.status()).toBe(200);
  const latest=(await updated.json()).revision;
  expect((await owner.put(url,{data:{revision,fields}})).status()).toBe(409);
  expect((await owner.delete(url,{data:{revision}})).status()).toBe(409);
  expect((await (await owner.get(url)).json()).draft.fields.eventName).toBe("Atualizado");
  expect((await owner.delete(url,{data:{revision:latest}})).status()).toBe(200);
  expect((await (await owner.get(url)).json()).draft).toBeNull();
 }finally{await Promise.all([owner.dispose(),other.dispose(),manager.dispose()]);}
});
