import {test,expect,type Page,type BrowserContext} from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import {writeFile} from "node:fs/promises";
const origin="http://127.0.0.1:3100";
const eventId="650000000000000000000001";
const roles=[{role:"organizer",letter:"A",path:"/organizador",login:"/entrar",heading:/^Olá, CI!$/},{role:"guest",letter:"E",path:"/convidado",login:"/convidado/entrar",heading:/^Olá, CI!$/},{role:"admin",letter:"D",path:"/admin",login:"/admin/entrar",heading:/^Visão geral$/}] as const;
function requireCI(){
 if(process.env.TICKETING_ISOLATED_TEST_DATABASE!=="true"||process.env.JWT_SECRET!=="ci-only-not-a-real-secret-0123456789")throw Error("Isolated CI required");
}
async function session(context:BrowserContext,role:string,letter:string){
 requireCI();
 await context.addCookies([{name:"conviteplus_"+role+"_session",value:letter.repeat(43),url:origin,httpOnly:true,sameSite:role==="admin"?"Strict":"Lax"}]);
}
async function capture(page:Page,path:string){
 await page.evaluate(async()=>{await document.fonts.ready;});
 await page.screenshot({path,fullPage:true,animations:"disabled",caret:"hide"});
}
test.beforeEach(async({page},info)=>{
 requireCI();
 if(info.project.name==="desktop")await page.setViewportSize({width:1440,height:900});
 await page.emulateMedia({reducedMotion:"reduce",colorScheme:"light"});
});
for(const r of roles){
 test("anonymous access is redirected: "+r.role,async({page})=>{
  await page.goto(r.path);
  await expect.poll(()=>new URL(page.url()).pathname).toBe(r.login);
 });
 test("authenticated panel baseline: "+r.role,async({context,page},info)=>{
  await session(context,r.role,r.letter);
  await page.goto(r.path);
  await expect(page.getByRole("heading",{name:r.heading})).toBeVisible();
  await capture(page,info.outputPath("panel-light.png"));
  const audit=await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
  const geometry=await page.evaluate(()=>({viewportWidth:window.innerWidth,documentWidth:document.documentElement.scrollWidth}));
  await writeFile(info.outputPath("panel-audit.json"),JSON.stringify({route:r.path,geometry,violations:audit.violations.map(v=>({id:v.id,impact:v.impact,targets:v.nodes.map(n=>n.target)}))},null,2)+"\n");
  // Diagnostic only: dark root class is not evidence of a working user theme switch.
  await page.evaluate(()=>document.documentElement.classList.add("dark"));
  await capture(page,info.outputPath("panel-dark.png"));
 });
}
test("optional guest contact details stay accessible without interrupting the panel",async({context,page})=>{
 await session(context,"guest","F");
 await page.goto("/convidado");
 await expect(page.getByRole("heading",{name:"Olá, CI!",exact:true})).toBeVisible();
 await expect(page.getByRole("dialog")).toHaveCount(0);
 await expect(page.getByText("Adicionar telefone é opcional. Você pode atualizar seus dados quando quiser.",{exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Revisar minha conta",exact:true}).click();
 const settings=page.getByRole("dialog",{name:"Configurações da conta"});
 await expect(settings).toBeVisible();
 await expect(settings.getByRole("textbox",{name:"Nome completo",exact:true})).toHaveValue("CI private guest 22");
 await page.keyboard.press("Escape");
 await expect(settings).toHaveCount(0);
 await expect(page.getByRole("heading",{name:"Olá, CI!",exact:true})).toBeVisible();
 await context.clearCookies();
 await session(context,"guest","E");
 await page.goto("/convidado");
 await expect(page.getByRole("heading",{name:"Olá, CI!",exact:true})).toBeVisible();
 await expect(page.getByRole("dialog")).toHaveCount(0);
});
test("organizer event API isolates tenants and rejects other session roles",async({playwright})=>{
 const endpoint="/api/organizador/eventos/"+eventId;
 const checks=[{role:"organizer",letter:"A",status:200},{role:"organizer",letter:"B",status:404},{role:"guest",letter:"E",status:401},{role:"admin",letter:"D",status:401}];
 for(const c of checks){
  const api=await playwright.request.newContext({baseURL:origin,extraHTTPHeaders:{Cookie:"conviteplus_"+c.role+"_session="+c.letter.repeat(43)}});
  try{expect((await api.get(endpoint)).status(),c.role+" "+c.letter).toBe(c.status);}finally{await api.dispose();}
 }
});
test("organizer creation entry and guest wallet are reachable",async({context,page},info)=>{
 await session(context,"organizer","A");
 await page.goto("/organizador/eventos/novo");
 await expect(page.getByRole("heading",{name:/O que você deseja criar|Novo convite/})).toBeVisible();
 await capture(page,info.outputPath("panel-creation.png"));
 await context.clearCookies();
 await session(context,"guest","E");
 await page.goto("/convidado/ingressos");
 await expect(page.getByRole("heading",{name:"Meus ingressos"})).toBeVisible();
 await capture(page,info.outputPath("panel-wallet.png"));
});

test("welcome artwork keeps its dimensions and greeting readable at desktop and mobile widths", async ({context,page},info) => {
  for (const r of roles.filter(role=>role.role!=="admin")) {
    await context.clearCookies();
    await session(context,r.role,r.letter);
    const widths=info.project.name==="desktop"?[1024,1280,1440]:[320,390];
    for (const width of widths) {
      await page.setViewportSize({width,height:900});
      await page.goto(r.path);
      const card=page.locator("[data-dashboard-welcome]");
      await expect(card.getByRole("heading",{name:r.heading})).toBeVisible();
      const art=card.locator("[data-welcome-art] img");
      await expect(art).toBeVisible();
      await expect.poll(()=>art.evaluate(img=>(img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
      const geometry=await card.evaluate(el=>{
        const copy=el.querySelector("[data-welcome-copy]")!;
        const image=el.querySelector("[data-welcome-art] img")!;
        const heading=copy.querySelector("h1")!;
        const cardRect=el.getBoundingClientRect(),copyRect=copy.getBoundingClientRect(),artRect=image.getBoundingClientRect();
        return {cardWidth:cardRect.width,copyWidth:copyRect.width,copyRight:copyRect.right,artLeft:artRect.left,artWidth:artRect.width,artHeight:artRect.height,headingHeight:heading.getBoundingClientRect().height,lineHeight:parseFloat(getComputedStyle(heading).lineHeight)};
      });
      expect(geometry.artWidth).toBeLessThanOrEqual(161);
      expect(geometry.artHeight).toBeLessThanOrEqual(161);
      expect(geometry.copyWidth).toBeGreaterThan(geometry.cardWidth*.45);
      expect(geometry.copyRight).toBeLessThanOrEqual(geometry.artLeft+1);
      expect(geometry.headingHeight).toBeLessThanOrEqual(geometry.lineHeight*3+1);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    }
  }
});
