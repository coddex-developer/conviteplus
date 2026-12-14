import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { writeFile } from "node:fs/promises";

const ticket = "650000000000000000000001";
const draft = "65b000000000000000000003";
const legacy = "65a000000000000000000001";
const origin = "http://127.0.0.1:3100";
const roles = { organizer:"A", guest:"E", admin:"D" } as const;
type Role = keyof typeof roles;
const routes: { name:string; path:string; role?:Role; session?:string; heading?:RegExp }[] = [
  {name:"home",path:"/"},
  {name:"legacy-event",path:"/e/"+legacy},
  {name:"ticket-list",path:"/ingressos"},
  {name:"ticket-public",path:"/ingressos/"+ticket,heading:/Evento CI ConvitePlus/},
  {name:"help",path:"/ajuda",heading:/Central de Ajuda/},
  {name:"organizer-login",path:"/entrar"},
  {name:"admin-login",path:"/admin/entrar"},
  {name:"guest-login",path:"/convidado/entrar"},
  {name:"organizer-events",path:"/organizador/eventos",role:"organizer"},
  {name:"invitation-detail",path:"/organizador/eventos/"+draft,role:"organizer",session:"B"},
  {name:"invitation-studio",path:"/organizador/eventos/"+draft+"/editar",role:"organizer",session:"B",heading:/Qual é a celebração|Encontre seu estilo|Conte sobre seu evento|Confirmação de presença|Escolha a imagem|Deixe com a sua cara|Lista de presentes|Revise as alterações/},
  {name:"invitation-preview",path:"/organizador/eventos/"+draft+"/visualizar",role:"organizer",session:"B",heading:/Prévia do convite/},
  {name:"ticket-management",path:"/organizador/eventos/"+ticket+"/ingressos",role:"organizer",heading:/Gestão de ingressos/},
  {name:"ticket-studio",path:"/organizador/eventos/"+ticket+"/editar",role:"organizer"},
  {name:"billing",path:"/organizador/assinatura",role:"organizer",heading:/Em breve, novidades|Sua assinatura|Seus créditos|Assinatura e créditos/},
  {name:"gate-panel",path:"/organizador/eventos/"+ticket+"/portaria",role:"organizer",heading:/^Evento CI ConvitePlus$/},
  {name:"gate-standalone",path:"/portaria/"+ticket,role:"organizer",heading:/^Evento CI ConvitePlus$/},
  {name:"guest-invitations",path:"/convidado/convites",role:"guest",heading:/Meus convites/},
  {name:"guest-wallet",path:"/convidado/ingressos",role:"guest",heading:/Meus ingressos/},
  {name:"guest-account",path:"/convidado/conta",role:"guest"},
  {name:"admin-events",path:"/admin/eventos",role:"admin"},
  {name:"admin-tickets",path:"/admin/ingressos",role:"admin",heading:/ConvitePlus Ingressos/},
  {name:"admin-settings",path:"/admin/configuracoes",role:"admin",heading:/Configurações/},
];
function requireCI(){
  const uri=process.env.MONGODB_URI;
  if(!uri||process.env.TICKETING_ISOLATED_TEST_DATABASE!=="true"||process.env.JWT_SECRET!=="ci-only-not-a-real-secret-0123456789")throw Error("Isolated CI required");
  const url=new URL(uri);
  if(url.protocol!=="mongodb:"||url.hostname!=="127.0.0.1"||url.port!=="27017"||url.pathname!=="/conviteplus_ci_browser"||url.username||url.password)throw Error("Refusing non-local database");
}
async function capture(page:Page,path:string){
  await page.evaluate(async()=>{await document.fonts.ready;});
  await page.screenshot({path,fullPage:true,animations:"disabled",caret:"hide",timeout:20000});
}
for(const route of routes){
  test("key route baseline: "+route.name,async({page,context},info)=>{
    requireCI();
    if(info.project.name==="desktop")await page.setViewportSize({width:1440,height:900});
    await page.clock.setFixedTime(new Date("2026-12-08T12:00:00Z"));
    await page.emulateMedia({colorScheme:"light",reducedMotion:"reduce"});
    if(route.role)await context.addCookies([{name:"conviteplus_"+route.role+"_session",value:(route.session??roles[route.role]).repeat(43),url:origin,httpOnly:true,sameSite:"Lax"}]);
    const response=await page.goto(route.path);
    expect(response?.ok(),route.path).toBeTruthy();
    expect(new URL(page.url()).pathname).toBe(route.path);
    const heading=route.heading?page.getByRole("heading",{name:route.heading}).first():page.locator("h1:visible,h2:visible").first();
    await expect(heading).toBeVisible();
    if(route.name.startsWith("gate-")){
      await expect(page.getByText("Entrada do evento",{exact:true})).toBeVisible();
      await expect(page.locator("[data-ticket-gate]")).toBeVisible();
    }
    const lightHeading=await heading.textContent();
    await capture(page,info.outputPath("route-light.png"));
    const axe=await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
    const geometry=await page.evaluate(()=>({viewportWidth:window.innerWidth,documentWidth:document.documentElement.scrollWidth}));
    // Existing root dark class, not proof of an implemented theme preference.
    await page.emulateMedia({colorScheme:"dark",reducedMotion:"reduce"});
    await page.evaluate(()=>document.documentElement.classList.add("dark"));
    await capture(page,info.outputPath("route-dark.png"));
    await writeFile(info.outputPath("route-audit.json"),JSON.stringify({route:route.path,scenario:route.name,project:info.project.name,heading:lightHeading,clientClock:"2026-12-08T12:00:00Z",serverClock:"real CI clock",geometry,violations:axe.violations.map(v=>({id:v.id,impact:v.impact,targets:v.nodes.map(n=>n.target)}))},null,2)+"\n");
  });
}


test("public homepage preserves native scrolling and omits retired sections",async({page})=>{
  requireCI();
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto("/");
  await expect(page.locator(".cp-home h1")).toBeVisible();
  await expect(page.locator(".cp-home h1")).toContainText("Organize sem complicação.");
  await expect(page.locator(".cp-home-hero")).toHaveAttribute("data-motion","false");
  await expect(page.getByRole("button",{name:"Pausar animações",exact:true})).toBeHidden();
  await expect(page.locator(".cp-home canvas,.cp-demo,#benefits")).toHaveCount(0);
  await expect(page.locator(".cps-model-stack .cps-model-card")).toHaveCount(6);
  await expect(page.locator(".cps-model-card").first()).toHaveCSS("position","relative");
  await expect(page.locator(".cps-gallery-window")).toHaveCount(0);
  await expect.poll(()=>page.locator(".cps-phone img").evaluate(element=>{const image=element as HTMLImageElement;return image.complete&&image.naturalWidth===280;})).toBe(true);
  await expect(page.locator(".cp-hero-photo")).toBeVisible();
  await expect.poll(()=>page.locator(".cps-hero-bg img").evaluate(element=>{const image=element as HTMLImageElement;return image.complete&&image.naturalWidth>0;})).toBe(true);
  await page.locator("#faq").scrollIntoViewIfNeeded();
  await expect(page.getByRole("link",{name:"Recebi um convite",exact:true})).toHaveAttribute("href","/convidado/entrar");
  const offers=page.locator("#planos");
  if(await offers.count()){
    await expect(offers.locator(".cp-home-offer-card").first()).toBeVisible();
    await expect(page.locator('.cp-home a[href="#planos"]')).toHaveCount(1);
  }else{
    await expect(page.locator('.cp-home a[href="#planos"]')).toHaveCount(0);
  }
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});

test("homepage GSAP motion respects pause and reduced motion",async({page})=>{
  requireCI();
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.goto("/");
  await expect(page.locator(".cp-home-hero")).toHaveAttribute("data-motion","true");
  if(await page.evaluate(()=>innerHeight>=520)) await expect(page.locator(".cps-model-card").first()).toHaveCSS("position","sticky");
  await page.getByRole("button",{name:"Pausar animações",exact:true}).click();
  await expect(page.locator(".cp-home-hero")).toHaveAttribute("data-motion","false");
  await expect(page.locator(".cps-model-card").first()).toHaveCSS("position","relative");
  await expect(page.locator(".cp-home h1")).toBeVisible();
  await page.getByRole("button",{name:"Retomar animações",exact:true}).click();
  await expect(page.locator(".cp-home-hero")).toHaveAttribute("data-motion","true");
  await page.emulateMedia({reducedMotion:"reduce"});
  await expect(page.locator(".cp-home-hero")).toHaveAttribute("data-motion","false");
  await page.locator("#faq").scrollIntoViewIfNeeded();
  await expect(page.locator("#faq h2")).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});

test("draft publication shows a credit quote and routes insufficient balance to the offers page",async({page,context})=>{
  requireCI();
  await context.addCookies([{name:"conviteplus_organizer_session",value:"B".repeat(43),url:origin,httpOnly:true,sameSite:"Lax"}]);
  let balance=5;
  let releaseQuote=()=>{};
  const quoteReady=new Promise<void>(resolve=>{releaseQuote=resolve;});
  await page.route("**/api/organizador/checkout?eventId="+draft+"&view=publication",async route=>{
    await quoteReady;
    return route.fulfill({json:{
    entitlements:{availableCredits:balance,publicationCreditCost:3,publicationAllowed:balance>=3,benefitKind:balance>=3?"package":null,subscriptionStatus:"inactive",subscription:null,monthlyUsage:{used:0,limit:0},message:"Escolha créditos."},
    event:{eventName:"Convite de teste",published:false},
  }});});
  await page.goto("/organizador/eventos/"+draft);
  const hero=page.locator("[data-event-hero]");
  await expect(hero.getByRole("link",{name:"Visualizar convite",exact:true})).toBeVisible();
  await expect(hero.getByRole("button",{name:"Copiar link do convite",exact:true})).toHaveCount(0);
  await hero.getByRole("button",{name:"Publicar convite",exact:true}).click();
  await expect(page.locator("[data-publication-skeleton]")).toBeVisible();
  await expect(page.getByRole("button",{name:"Confirmar publicação",exact:true})).toHaveCount(0);
  await expect(page.getByRole("button",{name:"Agora não",exact:true})).toBeInViewport();
  releaseQuote();
  await expect(page.getByText("Custo da publicação",{exact:true})).toBeVisible();
  await expect(page.getByRole("button",{name:"Confirmar publicação",exact:true})).toBeInViewport();
  await expect(page.getByRole("button",{name:"Agora não",exact:true})).toBeInViewport();
  await expect(page.getByRole("button",{name:"Confirmar publicação",exact:true})).toBeEnabled();
  await page.getByRole("button",{name:"Agora não",exact:true}).click();
  balance=1;
  await hero.getByRole("button",{name:"Publicar convite",exact:true}).click();
  await expect(page.getByText("Seu saldo não é suficiente",{exact:true})).toBeVisible();
  await expect(page.getByText("Faltam 2 créditos.",{exact:true})).toBeVisible();
  await expect(page.getByRole("button",{name:"Confirmar publicação",exact:true})).toHaveCount(0);
  await expect(page.getByRole("link",{name:"Adicionar créditos",exact:true})).toHaveAttribute("href","/organizador/assinatura/ofertas?tipo=creditos");
});

test("local cover publication survives restrictive CSP and recovers a lost publication response",async({page,context})=>{
  requireCI();
  await context.addCookies([{name:"conviteplus_organizer_session",value:"B".repeat(43),url:origin,httpOnly:true,sameSite:"Lax"}]);
  let uploads=0,publishes=0,published=false;
  const image="https://res.cloudinary.com/ci/image/upload/cover.jpg";
  await page.route("**/api/organizador/checkout?eventId="+draft+"&view=publication",route=>route.fulfill({json:{
    entitlements:{availableCredits:published?2:5,publicationCreditCost:3,publicationAllowed:!published,existingPublicationRight:published,benefitKind:published?null:"package",subscriptionStatus:"inactive",subscription:null,monthlyUsage:{used:0,limit:0},message:""},
    event:{eventName:"Convite de teste",published,localCoverPending:!published},
  }}));
  await page.route("**/api/organizador/uploads/image",async route=>{
    uploads++;
    expect(route.request().method()).toBe("POST");
    if(uploads===1)return route.fulfill({status:503,json:{message:"Não foi possível enviar a imagem."}});
    return route.fulfill({json:{url:image}});
  });
  await page.route("**/api/organizador/eventos/"+draft,async route=>{
    if(route.request().method()!=="PATCH")return route.continue();
    publishes++;
    expect(route.request().postDataJSON()).toMatchObject({published:true,benefitKind:"package",expectedPublicationCreditCost:3,image});
    published=true;
    // Simulate a committed publication whose response never reaches the browser.
    return route.abort("failed");
  });
  await page.goto("/organizador/eventos/"+draft);
  await page.evaluate(async eventId=>{
    const canvas=document.createElement("canvas");
    canvas.width=32;canvas.height=32;
    const drawing=canvas.getContext("2d")!;
    drawing.fillStyle="red";drawing.fillRect(0,0,32,32);
    const dataUrl=canvas.toDataURL("image/jpeg");
    const db=await new Promise<IDBDatabase>((resolve,reject)=>{
      const request=indexedDB.open("conviteplus-studio",1);
      request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains("covers"))request.result.createObjectStore("covers");};
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error);
    });
    try{
      await new Promise<void>((resolve,reject)=>{
        const transaction=db.transaction("covers","readwrite");
        transaction.oncomplete=()=>resolve();
        transaction.onerror=()=>reject(transaction.error);
        transaction.onabort=()=>reject(transaction.error);
        transaction.objectStore("covers").put({dataUrl},"event:"+eventId);
      });
    }finally{db.close();}
  },draft);
  await page.locator("[data-event-hero]").getByRole("button",{name:"Publicar convite",exact:true}).click();
  const confirm=page.getByRole("button",{name:"Confirmar publicação",exact:true});
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("Não foi possível enviar a imagem.");
  expect(uploads).toBe(1);
  expect(publishes).toBe(0);
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await expect(page.getByText("Convite publicado",{exact:true})).toBeVisible();
  expect(uploads).toBe(2);
  expect(publishes).toBe(1);
  await expect(confirm).toHaveCount(0);
});


test("private invitation preview uses the real invitation and accessible floating actions", async ({page,context}) => {
  requireCI();
  await context.addCookies([{name:"conviteplus_organizer_session",value:"B".repeat(43),url:origin,httpOnly:true,sameSite:"Lax"}]);
  await page.setViewportSize({width:375,height:667});
  await page.goto("/organizador/eventos/"+draft+"/visualizar");
  await expect(page.getByRole("heading",{name:"Prévia do convite",exact:true})).toBeVisible();
  await expect(page.locator("[data-dashboard-quick-nav]")).toHaveCount(0);
  await expect(page.locator(".invitation-view")).toBeVisible();
  await expect(page.getByRole("link",{name:"Voltar ao evento",exact:true})).toHaveAttribute("href","/organizador/eventos/"+draft);
  await expect(page.getByText("Confira o convite antes de publicar.",{exact:true})).toHaveCount(0);
  await page.getByRole("button",{name:"Abrir opções da prévia"}).click();
  await expect(page.getByRole("button",{name:"Testar abertura",exact:true})).toBeInViewport();
  await expect(page.getByRole("button",{name:"Testar efeito de confirmação",exact:true})).toBeInViewport();
  await expect(page.getByRole("link",{name:"Editar convite",exact:true})).toHaveAttribute("href","/organizador/eventos/"+draft+"/editar");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button",{name:"Abrir opções da prévia"})).toBeFocused();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});
