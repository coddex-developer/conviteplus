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
   if(f.design.opening==="balloons"){
    const progress=page.locator(".cp-balloon-progress");
    await expect(progress).toContainText("0 de 5");
    for(let i=1;i<=5;i++){
     const balloon=page.getByRole("button",{name:"Estourar balão "+i,exact:true});
     if(i===1&&info.project.name==="desktop"){
      const body=page.locator("[data-balloon-body=\"0\"]");
      const bounds=await body.boundingBox();
      if(!bounds)throw Error("Balloon hit area is missing");
      await page.mouse.move(bounds.x+bounds.width*.3,bounds.y+bounds.height*.5);
      await page.mouse.down();
      await page.mouse.move(bounds.x+bounds.width*.7,bounds.y+bounds.height*.5,{steps:5});
      await page.mouse.up();
     }else await balloon.click();
     if(i<5){
      await expect(progress).toContainText(i+" de 5");
      await expect(page.locator("article[data-invitation-layout]")).toBeHidden();
     }
    }
   }else if(f.design.opening==="christmas-star"){
    const opening=page.locator(".cp-xmas-opening");
    await expect(opening.getByRole("heading",{name:"Falta só um detalhe na nossa árvore"})).toBeVisible();
    await expect(opening).not.toContainText("Celebração de teste — "+f.key);
    await expect(opening.locator("[data-christmas-star=lit]")).toHaveCount(0);
    await expect(page.locator("article[data-invitation-layout]")).toBeHidden();
    await opening.getByRole("button",{name:"Acender a estrela no topo da árvore"}).click();
   }else await reveal.click();
  }
  const article=page.locator("article[data-invitation-layout]");
  await expect(article).toBeVisible();
  await expect(page.locator(".cp-ambient-control")).toHaveCount(0);
  await expect(page.locator(".cp-xmas-replay")).toHaveCount(0);
  await expect(article).toHaveAttribute("data-invitation-layout",f.layout);
  if(f.template==="natal-encantado"){
   await expect(page.locator(".cp-ambient")).toHaveAttribute("data-background-motion","snow-gold");
   await expect(article.locator("[data-christmas-star=lit]")).toHaveCount(1);
  }
  await expect(article.getByRole("heading",{name:"Celebração de teste — "+f.key})).toBeVisible();
  if(f.template==="boteco-brasileiro"){
   const caps=article.locator(".invite-countdown > span");
   await expect(article.locator(".invite-countdown-label")).toHaveText("Falta pouco pro brinde!");
   await expect(caps).toHaveCount(4);
   await expect(caps.locator("small")).toHaveText(["Dias","Horas","Min","Seg"]);
   expect(await caps.evaluateAll(elements=>elements.every(element=>getComputedStyle(element).clipPath.startsWith("polygon(")))).toBe(true);
  }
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


// Representative moving effect, separate from the reduced-motion matrix.
// Seek real CSS animations at fixed timeline positions; no runtime changes.
if ((process.env.CP_MATRIX_EFFECT ?? "pilot") === "pilot") {
 test("published invitation magic effect: controlled motion and reduced-motion preference", async ({page,context},info) => {
  requireCI();
  const fixture = (selectedMatrix() as Case[]).find(f => f.key === "aurora-de-cristal-magic-magic");
  if (!fixture) throw Error("Missing representative motion fixture");
  if (info.project.name === "desktop") await page.setViewportSize({width:1440,height:900});
  await page.clock.setFixedTime(new Date("2026-12-08T12:00:00Z"));
  await page.emulateMedia({colorScheme:"light",reducedMotion:"no-preference"});
  await context.addCookies([{name:"conviteplus_guest_session",value:"E".repeat(43),url:origin,httpOnly:true,sameSite:"Lax"}]);
  const token = createHmac("sha256",secret).update("conviteplus:event-invitation:"+fixture.id).digest("base64url");
  let submissions = 0;
  await page.route("**/api/rsvp/"+fixture.id, async route => {
   if (route.request().method() !== "POST") return route.continue();
   expect(route.request().postDataJSON()).toMatchObject({status:"confirmed",invitationToken:token});
   submissions++;
   await route.fulfill({status:201,contentType:"application/json",body:JSON.stringify({message:"Resposta registrada"})});
  });
  await page.goto("/convite/"+fixture.id+"?token="+encodeURIComponent(token));
  await page.getByRole("button",{name:"Revelar com um toque"}).click();
  await expect(page.locator("article[data-invitation-layout]")).toBeVisible();
  await page.getByRole("button",{name:"Eu vou",exact:true}).click();
  await page.getByRole("button",{name:"Enviar minha resposta",exact:true}).click();
  await expect(page.locator(".invitation-rsvp-panel__result")).toBeVisible();
  expect(submissions).toBe(1);
  const particles = page.locator(".cp-celebration-particle");
  await expect(particles).toHaveCount(22);
  await expect.poll(() => particles.evaluateAll(nodes =>
   nodes.filter(node => node.getAnimations().length > 0).length)).toBe(22);
  const seek = (time: number) => particles.evaluateAll(async (nodes,ms) => {
   const animations = nodes.flatMap(node => node.getAnimations());
   for (const animation of animations) animation.pause();
   await Promise.all(animations.map(animation => animation.ready));
   for (const animation of animations) animation.currentTime = ms;
   const node = nodes[0];
   const style = getComputedStyle(node);
   return {y:node.getBoundingClientRect().y,opacity:Number(style.opacity),animation:style.animationName};
  },time);
  const early = await seek(400);
  expect(early.animation).toBe("invite-rise");
  expect(early.opacity).toBeGreaterThan(0);
  await page.screenshot({path:info.outputPath("matrix-motion-early.png"),animations:"allow",caret:"hide"});
  const late = await seek(1000);
  expect(late.opacity).toBeGreaterThan(0);
  expect(late.y).toBeLessThan(early.y);
  await page.screenshot({path:info.outputPath("matrix-motion-late.png"),animations:"allow",caret:"hide"});
  await page.emulateMedia({reducedMotion:"reduce"});
  await expect(particles.first()).toBeHidden();
  await page.screenshot({path:info.outputPath("matrix-motion-reduced.png"),animations:"allow",caret:"hide"});
  await info.attach("motion-positions",{body:JSON.stringify({early,late,confirmation:"synthetic UI response",project:info.project.name}),contentType:"application/json"});
 });
}
