import {test,expect} from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const id="650000000000000000000001";
const baseURL="http://127.0.0.1:3100";
test("public event, sold-out state and login continuation",async({page})=>{
 await page.goto("/ingressos");
 await expect(page.getByRole("link",{name:/Evento CI ConvitePlus/})).toBeVisible();
 await page.getByRole("link",{name:/Evento CI ConvitePlus/}).click();
 await expect(page.getByRole("heading",{name:"Evento CI ConvitePlus"})).toBeVisible();
 await expect(page.getByText("Esgotado",{exact:true})).toBeVisible();
 await expect(page.getByRole("button",{name:"Adicionar Cortesia encerrada"})).toBeDisabled();
 await page.getByRole("button",{name:"Adicionar Cortesia disponível"}).click();
 const login=page.getByRole("link",{name:"Entrar para continuar"});
 await expect(login).toBeVisible();
 await expect(login).toHaveAttribute("href",/next=.*ingressos/);
 await expect(page.getByRole("button",{name:"Compartilhar evento"})).toBeVisible();
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBeTruthy();
});
test("ticket page serious accessibility checks",async({page})=>{
 await page.goto("/ingressos/"+id);
 await expect(page.getByRole("heading",{name:"Evento CI ConvitePlus"})).toBeVisible();
 const result=await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
 expect(result.violations.filter(x=>x.impact==="critical"||x.impact==="serious").map(x=>({id:x.id,impact:x.impact,nodes:x.nodes.map(n=>n.target)}))).toEqual([]);
});
test("admission rejects anonymous requests before origin checks and rejects foreign origins for authenticated owners",async({request,playwright})=>{
 const path="/api/organizador/eventos/"+id+"/ticket-check-in";
 const owner=await playwright.request.newContext({baseURL,extraHTTPHeaders:{Cookie:"conviteplus_organizer_session="+"A".repeat(43),Origin:baseURL}});
 try{
  const session=await owner.get("/api/organizador/auth");
  expect(session.status()).toBe(200);
  expect((await session.json()).organizationId).toBe("650000000000000000000004");
  const token="CP1_"+"a".repeat(39);
  const anonymous=await request.post(path,{headers:{Origin:baseURL},data:{token}});
  expect(anonymous.status()).toBe(401);
  expect((await anonymous.json()).code).toBe("UNAUTHENTICATED");
  const anonymousForeign=await request.post(path,{headers:{Origin:"https://example.invalid"},data:{token}});
  expect(anonymousForeign.status()).toBe(401);
  expect((await anonymousForeign.json()).code).toBe("UNAUTHENTICATED");
  const cross=await owner.post(path,{headers:{Origin:"https://example.invalid"},data:{token}});
  expect(cross.status()).toBe(403);
  expect((await cross.json()).code).toBe("INVALID_ORIGIN");
  const invalid=await owner.post(path,{data:{token:"invalid-token"}});
  expect(invalid.status()).toBe(400);
  expect((await invalid.json()).code).toBe("INVALID_TICKET");
 }finally{await owner.dispose();}
});

test("admin login distinguishes foreign origin, byte limits and invalid schema",async({request})=>{
 const path="/api/auth";
 const cross=await request.post(path,{headers:{Origin:"https://example.invalid"},data:{username:"ci",password:"ci"}});
 expect(cross.status()).toBe(403);
 expect((await cross.json()).code).toBe("INVALID_ORIGIN");
 const oversized=await request.post(path,{headers:{Origin:baseURL},data:{username:"ci",password:"a".repeat(5000)}});
 expect(oversized.status()).toBe(413);
 expect((await oversized.json()).code).toBe("BODY_TOO_LARGE");
 const invalid=await request.post(path,{headers:{Origin:baseURL},data:{username:"ci",password:"a".repeat(513)}});
 expect(invalid.status()).toBe(400);
 expect((await invalid.json()).code).toBe("INVALID_BODY");
});

test("email authentication distinguishes foreign origin, byte limits and invalid schema",async({request})=>{
 const endpoints=["/api/organizador/auth","/api/organizador/auth/codigo","/api/guest/auth/email/request","/api/guest/auth/email/verify"];
 for(const endpoint of endpoints){
  const bad=await request.post(endpoint,{headers:{Origin:"https://example.invalid"},data:{email:"ci@example.invalid",code:"123456"}});
  expect(bad.status(),endpoint+" origin").toBe(403);
  expect((await bad.json()).code).toBe("INVALID_ORIGIN");
  const large=await request.post(endpoint,{headers:{Origin:baseURL},data:{email:"a".repeat(5000),code:"123456"}});
  expect(large.status(),endpoint+" byte limit").toBe(413);
  expect((await large.json()).code).toBe("BODY_TOO_LARGE");
  const invalid=await request.post(endpoint,{headers:{Origin:baseURL},data:{email:"not-an-email",code:"short"}});
  expect(invalid.status(),endpoint+" schema").toBe(400);
  expect((await invalid.json()).code).toBe("INVALID_BODY");
 }
});

test("drafts reject anonymous access and authenticated cross-origin writes without altering saved data",async({request,playwright})=>{
 const path="/api/organizador/ticket-draft";
 const draft=await request.get(path);
 expect(draft.status()).toBe(403);
 expect((await draft.json()).code).toBe("FORBIDDEN");
 const fields={eventName:"Foreign origin must not save",ticketCategory:"Cursos",ticketAgeRating:"",dateOfEvent:"",timeOfEvent:"",endsAt:"",addressOfEvent:"",city:"",state:"",locationUrl:"",ticketDescription:"Synthetic CI draft"};
 const anonymous=await request.put(path,{headers:{Origin:baseURL},data:{revision:null,fields}});
 expect(anonymous.status()).toBe(403);
 expect((await anonymous.json()).code).toBe("FORBIDDEN");
 const owner=await playwright.request.newContext({baseURL,extraHTTPHeaders:{Cookie:"conviteplus_organizer_session="+"A".repeat(43),Origin:baseURL}});
 try{
  const before=await owner.get(path);expect(before.status()).toBe(200);
  const snapshot=await before.json();
  const cross=await owner.put(path,{headers:{Origin:"https://example.invalid"},data:{revision:snapshot.draft?.revision??null,fields}});
  expect(cross.status()).toBe(403);
  expect((await cross.json()).code).toBe("INVALID_ORIGIN");
  const after=await owner.get(path);expect(after.status()).toBe(200);
  expect(await after.json()).toEqual(snapshot);
 }finally{await owner.dispose();}
});
