import {test,expect,type Page} from "@playwright/test";
import {createHmac} from "node:crypto";
import {readFileSync} from "node:fs";
import {writeFile} from "node:fs/promises";
type Fixture={id:string;key:string;template:string;layout:string;image:string;state?:string;design?:{opening?:string;colors?:Record<string,string>;photoPositionX?:number;photoPositionY?:number}};
const fixtures=JSON.parse(readFileSync("tests/fixtures/invitation-visual.json","utf8")) as Fixture[];
const ciSecret="ci-only-not-a-real-secret-0123456789";
function token(id:string){
 if(process.env.TICKETING_ISOLATED_TEST_DATABASE!=="true"||process.env.JWT_SECRET!==ciSecret)throw Error("Synthetic CI credentials required");
 return createHmac("sha256",ciSecret).update("conviteplus:event-invitation:"+id).digest("base64url");
}
function url(f:Fixture){return "/convite/"+f.id+"?token="+encodeURIComponent(token(f.id));}
async function screenshot(page:Page,path:string){
 await page.evaluate(async()=>{await document.fonts.ready;});
 // Chromium does not reliably decode a lazy footer outside the viewport before
 // a full-page capture. Keep the original WebKit protocol: its archived pixels
 // reproduce exactly before the extra eager-image/paint synchronization.
 if(page.context().browser()?.browserType().name()==="chromium"){
  // The same PNG is used at two sizes. Chromium can derive the smaller decode
  // from the first cached raster, so finish the visible navbar raster first.
  // Discard this preparation capture; the final full-page comparison is exact.
  let navbarVisible=false;
  for(const logo of await page.locator("header img").all()){
   if(!await logo.isVisible())continue;
   await logo.evaluate(async el=>{await (el as HTMLImageElement).decode();});
   navbarVisible=true;
  }
  if(navbarVisible)await page.screenshot({fullPage:false,animations:"disabled",caret:"hide"});
  const logos=page.locator("footer img");
  for(const logo of await logos.all()){
   if(!await logo.isVisible())continue;
   await logo.evaluate(el=>{(el as HTMLImageElement).loading="eager";});
   await expect.poll(()=>logo.evaluate(el=>{const img=el as HTMLImageElement;return img.complete&&img.naturalWidth>0;})).toBe(true);
   await logo.evaluate(async el=>{await (el as HTMLImageElement).decode();});
  }
  await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
 }
 await page.screenshot({path,fullPage:true,animations:"disabled",caret:"hide"});
}
test.beforeEach(async({page},info)=>{
 if(info.project.name==="desktop")await page.setViewportSize({width:1440,height:900});
 await page.emulateMedia({reducedMotion:"reduce",colorScheme:"light"});
});
for(const f of fixtures.filter(f=>!f.state)){
 test("published invitation visual baseline: "+f.key,async({page},info)=>{
  await page.goto(url(f));
  const article=page.locator("article[data-invitation-layout]");
  if(f.design?.opening){
   const button=page.getByRole("button",{name:f.design.opening==="envelope"?"Abrir com um toque":"Revelar com um toque"});
   await expect(button).toBeVisible();
   await screenshot(page,info.outputPath("opening.png"));
   await button.click();
  }
  await expect(article).toBeVisible();
  await expect(article).toHaveAttribute("data-invitation-layout",f.layout);
  await expect(article.getByRole("heading",{name:"Celebração de teste — "+f.key})).toBeVisible();
  await expect(article).toHaveAttribute("data-photo-orientation",/^(horizontal|vertical|square)$/);
  if(f.design?.colors){
   for(const [name,value] of Object.entries(f.design.colors)){
    const variable="--invitation-"+(name==="button"?"accent":name);
    await expect.poll(()=>article.evaluate((el,key)=>getComputedStyle(el).getPropertyValue(key).trim(),variable)).toBe(value);
   }
  }
  if(f.design?.photoPositionX!=null&&f.design.photoPositionY!=null){
   await expect(article.getByRole("img")).toHaveCSS("background-position",f.design.photoPositionX+"% "+f.design.photoPositionY+"%");
  }
  await screenshot(page,info.outputPath("invitation.png"));
  // Capture existing overflow as evidence; do not silently declare the pre-refactor layout flawless.
  const geometry=await page.evaluate(()=>({
    viewportWidth:window.innerWidth, viewportHeight:window.innerHeight,
    documentWidth:document.documentElement.scrollWidth,
    articleWidth:document.querySelector("article[data-invitation-layout]")?.getBoundingClientRect().width??null,
    footerLogo:(()=>{const img=document.querySelector<HTMLImageElement>("footer img");if(!img)return null;const rect=img.getBoundingClientRect();return {x:rect.x,y:rect.y,width:rect.width,height:rect.height,naturalWidth:img.naturalWidth,naturalHeight:img.naturalHeight,complete:img.complete,devicePixelRatio:window.devicePixelRatio,objectFit:getComputedStyle(img).objectFit};})(),
  }));
  await writeFile(info.outputPath("geometry.json"),JSON.stringify({...geometry,overflow:geometry.documentWidth>geometry.viewportWidth+1},null,2)+"\n");
  if(f.key==="custom-envelope"){
   // Synthetic dark root class only: this is not a test of a theme preference control.
   await page.evaluate(()=>document.documentElement.classList.add("dark"));
   await expect.poll(()=>article.evaluate(el=>getComputedStyle(el).getPropertyValue("--invitation-background").trim())).toBe("#101010");
   await screenshot(page,info.outputPath("dark-root.png"));
  }
 });
}
test("closed invitation hides private details and exposes minimal API response",async({page,request},info)=>{
 const f=fixtures.find(f=>f.state==="closed")!;
 const response=await request.get("/api/rsvp/"+f.id+"/invitation",{headers:{"X-Invitation-Token":token(f.id)}});
 expect(response.status()).toBe(200);
 expect(await response.json()).toEqual({_id:f.id,eventName:"Celebração de teste — "+f.key,deadlinePassed:true});
 await page.goto(url(f));
 await expect(page.getByText("As confirmações deste evento foram encerradas.")).toBeVisible();
 await expect(page.getByText("Jardim de teste")).toHaveCount(0);
 await expect(page.locator("article[data-invitation-layout]")).toHaveCount(0);
 await screenshot(page,info.outputPath("closed.png"));
});
test("unpublished and invalid-token invitations are refused by the real API",async({request})=>{
 const f=fixtures.find(f=>f.state==="unpublished")!;
 expect((await request.get("/api/rsvp/"+f.id+"/invitation",{headers:{"X-Invitation-Token":token(f.id)}})).status()).toBe(404);
 const active=fixtures[0];
 expect((await request.get("/api/rsvp/"+active.id+"/invitation",{headers:{"X-Invitation-Token":"x".repeat(43)}})).status()).toBe(404);
});
