import {test,expect,type Page} from "@playwright/test";
import {createHmac} from "node:crypto";
import {writeFile} from "node:fs/promises";
import {selectedMatrix} from "../fixtures/invitation-matrix.mjs";

const origin="http://127.0.0.1:3100";
const secret="ci-only-not-a-real-secret-0123456789";
type Case={id:string;key:string;template:string;layout:string;design:{effect:string;opening:string}};
function requireCI(){
 const uri=process.env.MONGODB_URI;
 if(!uri||process.env.TICKETING_ISOLATED_TEST_DATABASE!=="true"||process.env.JWT_SECRET!==secret)throw Error("Isolated CI required");
 const url=new URL(uri);
 if(url.protocol!=="mongodb:"||url.hostname!=="127.0.0.1"||url.port!=="27017"||url.pathname!=="/conviteplus_ci_browser"||url.username||url.password)throw Error("Refusing non-local database");
}
async function capture(page:Page,path:string){
 await page.evaluate(async()=>{await document.fonts.ready;});
 const logo=page.locator("footer img").first();
 if(await logo.isVisible()){
  await logo.scrollIntoViewIfNeeded();
  await expect.poll(()=>logo.evaluate(el=>(el as HTMLImageElement).complete&&(el as HTMLImageElement).naturalWidth>0)).toBe(true);
  await logo.evaluate(async el=>{await (el as HTMLImageElement).decode();});
  await page.evaluate(()=>window.scrollTo(0,0));
 }
 await page.screenshot({path,fullPage:true,animations:"disabled",caret:"hide"});
}
for(const f of selectedMatrix() as Case[])for(const theme of ["light","dark"] as const){
 test("matrix "+f.key+" "+theme,async({page,context,request},info)=>{
  requireCI();
  if(info.project.name==="desktop")await page.setViewportSize({width:1440,height:900});
  await page.clock.setFixedTime(new Date("2026-12-08T12:00:00Z"));
  await page.emulateMedia({colorScheme:theme,reducedMotion:"reduce"});
  await context.addCookies([{name:"conviteplus_guest_session",value:"E".repeat(43),url:origin,httpOnly:true,sameSite:"Lax"}]);
  const token=createHmac("sha256",secret).update("conviteplus:event-invitation:"+f.id).digest("base64url");
  const api=await request.get("/api/rsvp/"+f.id+"/invitation",{headers:{"X-Invitation-Token":token}});
  expect(api.status()).toBe(200);
  const data=await api.json();
  expect(data.invitationDesign).toMatchObject({template:f.template,...f.design});
  // For the matrix only, capture the real UI response to a synthetic successful
  // RSVP. Actual writes/auth/limits are independently covered by the business
  // journey, so four renders of a fixture cannot consume the same guest slot.
  let submitted=0;
  await page.route("**/api/rsvp/"+f.id,async route=>{
   if(route.request().method()!=="POST")return route.continue();
   expect(route.request().postDataJSON()).toMatchObject({status:"confirmed",invitationToken:token});
   submitted++;
   await route.fulfill({status:201,contentType:"application/json",body:JSON.stringify({message:"Resposta registrada"})});
  });
  await page.goto("/convite/"+f.id+"?token="+encodeURIComponent(token));
  if(theme==="dark")await page.evaluate(()=>document.documentElement.classList.add("dark"));
  if(f.design.opening!=="none"){
   const reveal=page.getByRole("button",{name:f.design.opening==="envelope"?"Abrir com um toque":"Revelar com um toque"});
   await expect(reveal).toBeVisible();
   await capture(page,info.outputPath("matrix-opening.png"));
   await reveal.click();
  }
  const article=page.locator("article[data-invitation-layout]");
  await expect(article).toBeVisible();
  await expect(article).toHaveAttribute("data-invitation-layout",f.layout);
  await expect(article.getByRole("heading",{name:"Celebração de teste — "+f.key})).toBeVisible();
  await capture(page,info.outputPath("matrix-invitation.png"));
  await page.getByRole("button",{name:"Eu vou",exact:true}).click();
  await page.getByRole("button",{name:"Enviar minha resposta",exact:true}).click();
  await expect(page.locator(".invitation-rsvp-panel__result")).toBeVisible();
  expect(submitted).toBe(1);
  if(f.design.effect==="fireworks")await expect(page.locator(".invitation-page ~ div canvas").or(page.locator("canvas"))).toHaveCount(1);
  else if(f.design.effect==="none")await expect(page.locator(".cp-celebration-particle")).toHaveCount(0);
  else await expect(page.locator(".cp-celebration-particle")).toHaveCount(22);
  await capture(page,info.outputPath("matrix-confirmed.png"));
  const geometry=await page.evaluate(()=>({viewportWidth:innerWidth,documentWidth:document.documentElement.scrollWidth,devicePixelRatio}));
  await writeFile(info.outputPath("matrix.json"),JSON.stringify({key:f.key,template:f.template,...f.design,theme,project:info.project.name,geometry,confirmation:"synthetic successful UI response; actual API covered separately",reducedMotion:true},null,2)+"\n");
 });
}
