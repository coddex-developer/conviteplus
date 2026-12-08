import {test,expect} from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const id="650000000000000000000001";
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
test("anonymous and cross-origin admission are refused",async({request})=>{
 const path="/api/organizador/eventos/"+id+"/ticket-check-in";
 const cross=await request.post(path,{headers:{Origin:"https://example.invalid"},data:{token:"CP1_"+"a".repeat(39)}});
 expect(cross.status()).toBe(403);
 const anonymous=await request.post(path,{headers:{Origin:"http://127.0.0.1:3100"},data:{token:"CP1_"+"a".repeat(39)}});
 expect([401,403,404]).toContain(anonymous.status());
});

test("admin rejects cross-origin and oversized login bodies",async({request})=>{
 const path="/api/auth";
 const cross=await request.post(path,{headers:{Origin:"https://example.invalid"},data:{username:"ci",password:"ci"}});
 expect(cross.status()).toBe(403);
 const oversized=await request.post(path,{headers:{Origin:"http://127.0.0.1:3100"},data:{username:"ci",password:"a".repeat(5000)}});
 expect(oversized.status()).toBe(400);
});

test("email authentication rejects cross-origin, oversized payloads and anonymous drafts",async({request})=>{
 const endpoints=["/api/organizador/auth","/api/organizador/auth/codigo","/api/guest/auth/email/request","/api/guest/auth/email/verify"];
 for(const endpoint of endpoints){
  const bad=await request.post(endpoint,{headers:{Origin:"https://example.invalid"},data:{email:"ci@example.invalid",code:"123456"}});
  expect(bad.status()).toBe(403);
  const large=await request.post(endpoint,{headers:{Origin:"http://127.0.0.1:3100"},data:{email:"a".repeat(5000),code:"123456"}});
  expect(large.status()).toBe(400);
 }
 const draft=await request.get("/api/organizador/ticket-draft");expect(draft.status()).toBe(403);
 const cross=await request.put("/api/organizador/ticket-draft",{headers:{Origin:"https://example.invalid"},data:{revision:null,fields:{}}});expect(cross.status()).toBe(403);
});
