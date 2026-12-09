import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { writeFile } from "node:fs/promises";
import { createHmac } from "node:crypto";

const ticket = "650000000000000000000001";
const draft = "65b000000000000000000003";
const legacy = "65a000000000000000000001";
const publishedInvitation = "670000000000000000000001";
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
  {name:"invitation-public",path:"/convite/"+publishedInvitation,heading:/Convite publicado do piloto/},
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
    const path = route.name === "invitation-public" ? `${route.path}?token=${createHmac("sha256", process.env.JWT_SECRET!).update(`conviteplus:event-invitation:${publishedInvitation}`).digest("base64url")}` : route.path;
    const response=await page.goto(path);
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
