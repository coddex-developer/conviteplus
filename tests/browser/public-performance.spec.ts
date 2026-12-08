import {test,expect} from "@playwright/test";
import {createHmac} from "node:crypto";
import {writeFile} from "node:fs/promises";
const secret="ci-only-not-a-real-secret-0123456789",id="65a000000000000000000001";
const routeCases=[{key:"home",path:"/",heading:"h1"},{key:"invitation",path:"/convite/"+id+"?token="+createHmac("sha256",secret).update("conviteplus:event-invitation:"+id).digest("base64url"),heading:"article[data-invitation-layout] h2"},{key:"tickets",path:"/ingressos",heading:"h1"}];
for(const route of routeCases){
 test("local navigation performance: "+route.key,async({page},info)=>{
  if(process.env.TICKETING_ISOLATED_TEST_DATABASE!=="true"||process.env.JWT_SECRET!==secret)throw Error("Isolated CI required");
  if(info.project.name==="desktop")await page.setViewportSize({width:1440,height:900});
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.addInitScript(()=>{
   const stats:{lcp:number|null;cls:number|null;sessionValue:number;sessionStart:number;lastShift:number}={lcp:null,cls:null,sessionValue:0,sessionStart:0,lastShift:0};
   Object.defineProperty(window,"__ciPerf",{value:stats});
   const supported=PerformanceObserver.supportedEntryTypes??[];
   if(supported.includes("largest-contentful-paint"))new PerformanceObserver(list=>{
    for(const entry of list.getEntries())stats.lcp=entry.startTime;
   }).observe({type:"largest-contentful-paint",buffered:true});
   if(supported.includes("layout-shift")){stats.cls=0;new PerformanceObserver(list=>{
    for(const entry of list.getEntries()){
     const shift=entry as PerformanceEntry & {hadRecentInput:boolean;value:number};
     if(shift.hadRecentInput)continue;
     if(stats.sessionValue===0||shift.startTime-stats.lastShift>1000||shift.startTime-stats.sessionStart>5000){stats.sessionStart=shift.startTime;stats.sessionValue=0;}
     stats.sessionValue+=shift.value;stats.lastShift=shift.startTime;stats.cls=Math.max(stats.cls??0,stats.sessionValue);
    }
   }).observe({type:"layout-shift",buffered:true});}
  });
  const response=await page.goto(route.path);
  expect(response?.ok()).toBeTruthy();
  await expect(page.locator(route.heading).first()).toBeVisible();
  await page.evaluate(async()=>{await document.fonts.ready;});
  // Fixed observation window for lab diagnostics, not a real-user metric.
  await page.waitForTimeout(2000);
  const metrics=await page.evaluate(()=>{
   const stats=(window as unknown as {__ciPerf?:{lcp:number|null;cls:number|null}}).__ciPerf;
   const nav=performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming|undefined;
   const resources=performance.getEntriesByType("resource") as PerformanceResourceTiming[];
   const local=resources.filter(x=>new URL(x.name,location.href).origin===location.origin);
   return {lcpMs:stats?.lcp??null,cls:stats?.cls??null,ttfbMs:nav?.responseStart??null,domContentLoadedMs:nav?.domContentLoadedEventEnd??null,localResourceCount:local.length,localTransferredBytes:local.reduce((n,x)=>n+x.transferSize,0),localJsTransferredBytes:local.filter(x=>x.initiatorType==="script"||new URL(x.name).pathname.endsWith(".js")).reduce((n,x)=>n+x.transferSize,0),viewportWidth:window.innerWidth};
  });
  await writeFile(info.outputPath("performance.json"),JSON.stringify({route:route.key,browser:info.project.name,environment:"local CI, unthrottled, single navigation",...metrics},null,2)+"\n");
 });
}
