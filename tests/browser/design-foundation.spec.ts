import {test,expect} from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("foundation catalog supports keyboard, form descriptions, local theme and mobile targets",async({page},info)=>{
 test.skip(process.env.VERCEL_ENV!=="preview","Catalog requires preview environment");
 if(info.project.name==="desktop")await page.setViewportSize({width:1440,height:900});
 await page.goto("/dev/ui");
 await expect(page.getByRole("heading",{name:"Fundação visual"})).toBeVisible();
 const scope=page.locator('[data-cp-app-scope="candidate"]');
 const name=page.getByRole("textbox",{name:"Nome do evento"});
 await name.fill("Evento de demonstração");
 await expect(name).toHaveValue("Evento de demonstração");
 await expect(name).toHaveAccessibleDescription("Use um nome fácil de reconhecer.");
 const invalid=page.getByRole("textbox",{name:"E-mail"});
 await expect(invalid).toHaveAttribute("aria-invalid","true");
 await expect(invalid).toHaveAccessibleDescription("Informe um e-mail válido.");
 await page.getByRole("combobox",{name:"Ocasião"}).selectOption("wedding");
 await expect(page.getByRole("combobox",{name:"Ocasião"})).toHaveValue("wedding");
 await expect(page.getByRole("button",{name:"Salvando"})).toBeDisabled();
 await page.getByRole("button",{name:"Continuar"}).focus();
 await page.keyboard.press("Enter");
 await expect(page.getByRole("status")).toHaveText("Ação de demonstração concluída.");
 for(const theme of ["Claro","Escuro"]){
  await page.getByRole("button",{name:theme,exact:true}).click();
  await expect(scope).toHaveAttribute("data-theme",theme==="Claro"?"light":"dark");
  await expect(page.locator("html")).not.toHaveClass(/(^|\s)dark(\s|$)/);
  const geometry=await scope.evaluate(el=>({width:el.clientWidth,scroll:el.scrollWidth,targets:[...el.querySelectorAll("button,input,select,textarea")].map(c=>c.getBoundingClientRect().height)}));
  expect(geometry.scroll).toBeLessThanOrEqual(geometry.width+1);
  expect(geometry.targets.every(h=>h>=44)).toBeTruthy();
  const report=await new AxeBuilder({page}).include('[data-cp-app-scope="candidate"]').withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
  expect(report.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))).toEqual([]);
  await page.evaluate(async()=>{await document.fonts.ready;});
  await page.screenshot({path:info.outputPath(theme==="Claro"?"foundation-light.png":"foundation-dark.png"),fullPage:true,animations:"disabled"});
 }
 await page.getByRole("button",{name:"Sistema",exact:true}).click();
 await page.emulateMedia({colorScheme:"dark"});
 await expect(scope).toHaveCSS("color-scheme","dark");
 await page.emulateMedia({colorScheme:"light"});
 await expect(scope).toHaveCSS("color-scheme","light");
});
