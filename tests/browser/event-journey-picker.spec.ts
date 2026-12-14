import { test, expect } from "@playwright/test";

test("creation journey cards retain access controls and mobile credit-card navigation", async ({ page, context }, info) => {
  await context.addCookies([{ name:"conviteplus_organizer_session", value:"A".repeat(43), url:"http://127.0.0.1:3100", httpOnly:true, sameSite:"Lax" }]);
  for (const width of info.project.name==="desktop" ? [1440,1024] : [320,375,390,430]) {
    await page.setViewportSize({width,height:900});
    await page.goto("/organizador/eventos/novo");
    const invite=page.locator('[data-event-journey="invitation"]');
    const ticket=page.locator('[data-event-journey="ticket"]');
    await expect(invite.getByRole("heading",{name:"Convite digital"})).toBeVisible();
    await expect(ticket.getByRole("heading",{name:"Evento com ingressos"})).toBeVisible();
    await expect(invite.getByRole("link",{name:"Criar convite"})).toHaveAttribute("href","/organizador/eventos/novo?modalidade=convite");
    const ticketAction=ticket.getByRole("link",{name:"Criar evento com ingressos"});
    if(await ticketAction.count()) await expect(ticketAction).toHaveAttribute("href","/organizador/eventos/novo?modalidade=ingressos");
    else {
      const comingSoon = ticket.getByRole("button",{name:"Criar evento com ingressos",exact:true});
      if(await comingSoon.count()){
        await expect(ticket.getByText("Em breve",{exact:true})).toBeVisible();
        await comingSoon.click();
        const notice=page.getByRole("dialog",{name:"Ingressos em breve!"});
        await expect(notice).toBeVisible();
        await notice.getByRole("button",{name:"Entendi",exact:true}).click();
        await expect(notice).not.toBeVisible();
        await expect(page).toHaveURL(/\/organizador\/eventos\/novo$/);
      }else await expect(ticket.getByText("Indisponível neste momento")).toBeVisible();
    }
    for(const name of ["invitation","ticket"]){const response=await page.request.get("/images/journeys/"+name+".webp");expect(response.ok()).toBeTruthy();expect(response.headers()["content-type"]).toContain("image/webp");}
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    if(width<1024){const subscription=page.locator("[data-dashboard-quick-nav]").getByRole("link",{name:"Assinatura"});await expect(subscription).toBeVisible();await expect(subscription.locator("svg")).toHaveCount(1);await expect(subscription.locator("img")).toHaveCount(0);}
    await page.screenshot({path:info.outputPath("journey-"+width+".png"),fullPage:true});
  }
});
