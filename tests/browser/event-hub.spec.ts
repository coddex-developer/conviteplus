import { test, expect, type BrowserContext } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const rsvp="660000000000000000000001", archived="660000000000000000000002", ticket="650000000000000000000001";
const eventUrl=(id:string)=>`/organizador/eventos/${id}`;
async function signIn(context:BrowserContext,token:string){await context.addCookies([{name:"conviteplus_organizer_session",value:token.repeat(43),url:"http://127.0.0.1:3100",httpOnly:true,sameSite:"Lax"}]);}
test("RSVP hero precedes the sticky horizontal tabs and all content fits mobile",async({page,context},info)=>{
 await signIn(context,"A");
 for(const width of info.project.name==="desktop"?[1440,1024,768]:[320,375,390,414,430]){
  await page.setViewportSize({width,height:900});
  await page.goto(eventUrl(rsvp));
  const hero=page.locator("[data-event-hero]"),nav=page.locator("[data-event-section-nav]"),metrics=page.locator("[data-event-metrics]");
  await expect(hero).toBeVisible();
  await expect(nav).toHaveCount(1);
  await expect(nav.getByRole("link",{name:"Visão geral",exact:true})).toHaveAttribute("aria-current","page");
  const order=await page.evaluate(()=>{const hero=document.querySelector("[data-event-hero]")!,nav=document.querySelector("[data-event-section-nav]")!,metrics=document.querySelector("[data-event-metrics]")!;return Boolean(hero.compareDocumentPosition(nav)&Node.DOCUMENT_POSITION_FOLLOWING)&&Boolean(nav.compareDocumentPosition(metrics)&Node.DOCUMENT_POSITION_FOLLOWING)});
  expect(order).toBe(true);
  await expect(nav).toHaveCSS("position","sticky");
  await expect(nav.locator("ul")).toHaveCSS("overflow-x","auto");
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  const bounds=await page.locator("[data-event-hero], [data-event-section-nav], [data-event-metrics], [data-event-guests]").evaluateAll(nodes=>nodes.map(n=>({left:n.getBoundingClientRect().left,right:n.getBoundingClientRect().right,viewport:innerWidth})));
  expect(bounds.every(b=>b.left>=-1&&b.right<=b.viewport+1)).toBe(true);
  await expect(nav.getByRole("link",{name:"Vendas",exact:true})).toHaveCount(0);
  await expect(nav.getByRole("link",{name:"Imprimir lista",exact:true})).toHaveCount(0);
  await expect(nav.getByRole("link",{name:"Convidados",exact:true})).toHaveCount(0);
  await expect(page.getByRole("link",{name:/Ver lista/})).toBeVisible();
  for(const link of await nav.getByRole("link").all())expect((await link.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await page.screenshot({path:info.outputPath(`event-overview-${width}.png`),fullPage:true});
 }
 await page.getByRole("link",{name:/Ver lista/}).click();
 await expect(page).toHaveURL(new RegExp(`${rsvp}/convidados$`));
 await expect(page.locator("[data-event-section-nav]").getByRole("link",{name:"Convidados",exact:true})).toHaveAttribute("aria-current","page");
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 await page.locator("[data-event-section-nav]").getByRole("link",{name:"Visão geral",exact:true}).click();
 await expect(page.locator("[data-event-hero]")).toBeVisible();
 await context.addCookies([{name:"cp_app_theme",value:"dark",url:"http://127.0.0.1:3100",sameSite:"Lax"}]);
 await page.emulateMedia({colorScheme:"dark",reducedMotion:"reduce"});
 await page.reload();
 await expect(page.locator("[data-event-hero]")).toBeVisible();
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 const audit=await new AxeBuilder({page}).include("[data-event-hero]").include("[data-event-section-nav]").include("[data-event-metrics]").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
 expect(audit.violations.map(v=>v.id)).toEqual([]);
 await page.screenshot({path:info.outputPath("event-overview-dark.png"),fullPage:true});
 await page.goto(eventUrl(rsvp)+"/editar");
 await expect(page.locator("[data-event-hub]")).toHaveCount(0);
});
test("ticket, gate, archived and foreign organization preserve distinct capabilities",async({page,context})=>{
 const nav=page.locator("[data-event-section-nav]");
 await signIn(context,"A");
 await page.goto(eventUrl(ticket)+"/ingressos");
 await expect(nav.getByRole("link",{name:"Vendas",exact:true})).toBeVisible();
 await expect(nav.getByRole("link",{name:"Participantes",exact:true})).toBeVisible();
 await expect(nav.getByRole("link",{name:"Convidados",exact:true})).toHaveCount(0);
 await page.goto(eventUrl(archived));
 await expect(page.locator("[data-event-hero]")).toContainText("Arquivado");
 await expect(nav.getByRole("link")).toHaveCount(2);
 await expect(nav.getByRole("link",{name:"Relatório",exact:true})).toBeVisible();
 await signIn(context,"G");
 await page.goto(eventUrl(ticket)+"/portaria");
 await expect(nav.getByRole("link",{name:"Portaria",exact:true})).toBeVisible();
 for(const label of ["Vendas","Participantes","Relatório"])await expect(nav.getByRole("link",{name:label,exact:true})).toHaveCount(0);
 await signIn(context,"B");
 await page.goto(eventUrl(rsvp));
 await expect(page.locator("[data-event-hub]")).toHaveCount(0);
 expect((await page.request.get(`/api/organizador/eventos/${rsvp}`)).status()).toBe(404);
});
test("anonymous event navigation requires an organizer session",async({page})=>{
 await page.goto(eventUrl(rsvp));await expect(page).toHaveURL(/\/entrar(?:\?|$)/);await expect(page.locator("[data-event-hub]")).toHaveCount(0);
});
