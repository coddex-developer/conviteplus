import {test,expect} from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("foundation catalog supports keyboard, form descriptions, local theme and mobile targets",async({page},info)=>{
 test.skip(process.env.VERCEL_ENV!=="preview","Catalog requires preview environment");
 if(info.project.name==="desktop")await page.setViewportSize({width:1440,height:900});
 await page.goto("/dev/ui");
 await expect(page.locator('[data-foundation-ready="true"]')).toBeVisible();
 await expect(page.getByRole("heading",{name:"Fundação visual"})).toBeVisible();
 await expect(page.locator('[data-cp-app-scope="candidate"]')).toHaveClass(/cp-foundation-scope/);
 const scope=page.locator('[data-cp-app-scope="candidate"]');
 const name=page.getByRole("textbox",{name:"Nome do evento"});
 await name.fill("Evento de demonstração");
 await expect(name).toHaveValue("Evento de demonstração");
 await expect(name).toHaveAccessibleDescription("Use um nome fácil de reconhecer.");
 const invalid=page.getByRole("textbox",{name:"E-mail"});
 await expect(invalid).toHaveAttribute("aria-invalid","true");
 await expect(invalid).toHaveAccessibleDescription("Informe um e-mail válido.");
 await page.getByRole("combobox",{name:"Ocasião"}).click();
 await page.getByRole("option",{name:"Casamento",exact:true}).click();
 await expect(page.getByRole("combobox",{name:"Ocasião"})).toContainText("Casamento");
 await expect(page.getByRole("button",{name:"Salvando"})).toBeDisabled();
 await page.getByRole("button",{name:"Continuar"}).focus();
 await page.keyboard.press("Enter");
 await expect(page.locator("[data-foundation-action-status]")).toHaveText("Ação de demonstração concluída.");
 for(const theme of ["Claro","Escuro"]){
  await page.getByRole("button",{name:theme,exact:true}).click();
  await expect(scope).toHaveAttribute("data-theme",theme==="Claro"?"light":"dark");
  await expect(scope).toHaveCSS("background-color",theme==="Claro"?"rgb(247, 248, 252)":"rgb(23, 25, 35)");
  await expect(page.locator("html")).not.toHaveClass(/(^|\s)dark(\s|$)/);
  // The scope switches immediately, but descendant button colors transition.
  // Audit their settled palette without waiting on perpetual loading spinners.
  await scope.evaluate(async el=>{await Promise.all(el.getAnimations({subtree:true}).filter(animation=>Number.isFinite(animation.effect?.getComputedTiming().endTime)).map(animation=>animation.finished.catch(()=>{})));});
  const geometry=await scope.evaluate(el=>({width:el.clientWidth,scroll:el.scrollWidth,targets:[...el.querySelectorAll("button,input:not([type=checkbox]):not([type=radio]),select,textarea")].filter(c=>c.getClientRects().length>0&&!c.closest('[aria-hidden="true"],[hidden],[inert]')).map(c=>({label:c.getAttribute("aria-label")||c.textContent?.trim()||c.id||c.getAttribute("type"),height:c.getBoundingClientRect().height}))}));
  expect(geometry.scroll).toBeLessThanOrEqual(geometry.width+1);
  expect(geometry.targets.filter(t=>t.height<44)).toEqual([]);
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

test("catalog persists theme and dialogs retain scope, focus and safe cancellation",async({page,context})=>{
 test.skip(process.env.VERCEL_ENV!=="preview","Catalog requires preview environment");
 await page.goto("/dev/ui");
 await expect(page.locator('[data-foundation-ready="true"]')).toBeVisible();
 const scope=page.locator('[data-cp-app-scope="candidate"]');
 await page.getByRole("button",{name:"Escuro",exact:true}).click();
 await expect.poll(async()=> (await context.cookies()).find(c=>c.name==="cp_ui_catalog_theme")?.value).toBe("dark");
 await page.reload();
 await expect(scope).toHaveAttribute("data-theme","dark");
 const cookie=(await context.cookies()).find(c=>c.name==="cp_ui_catalog_theme");
 expect(cookie?.path).toBe("/dev/ui");
 const trigger=page.getByRole("button",{name:"Abrir confirmação",exact:true});
 await trigger.click();
 const dialog=page.getByRole("dialog",{name:"Excluir exemplo?"});
 await expect(dialog).toBeVisible();
 await expect(dialog.getByRole("button",{name:"Cancelar",exact:true})).toBeFocused();
 await expect(dialog).toHaveCSS("background-color","rgb(34, 37, 50)");
 const axe=await new AxeBuilder({page}).include("dialog[open]").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
 expect(axe.violations.map(v=>v.id)).toEqual([]);
 await page.keyboard.press("Escape");
 await expect(dialog).not.toBeVisible();
 await expect(trigger).toBeFocused();
 await trigger.click();
 await dialog.getByRole("button",{name:"Confirmar exclusão"}).click();
 await expect(dialog).not.toBeVisible();
 await expect(page.locator("[data-foundation-action-status]")).toHaveText("Exclusão de demonstração confirmada.");
 await expect(trigger).toBeFocused();
 await page.getByRole("button",{name:"Sistema",exact:true}).click();
 await expect.poll(async()=> (await context.cookies()).find(c=>c.name==="cp_ui_catalog_theme")?.value).toBe("system");
 await page.reload();
 await expect(scope).toHaveAttribute("data-theme","system");
});

test("catalog table, navigation and calendar operate on sample data",async({page})=>{
 test.skip(process.env.VERCEL_ENV!=="preview","Catalog requires preview environment");
 await page.goto("/dev/ui");
 await expect(page.locator('[data-foundation-ready="true"]')).toBeVisible();
 const search=page.getByRole("searchbox",{name:"Buscar eventos"});
 await search.fill("Formatura");
 await expect(search).toHaveValue("Formatura");
 await expect(page.getByText("Formatura de exemplo",{exact:true}).and(page.locator(":visible"))).toBeVisible();
 await search.fill("inexistente");
 await expect(page.getByText("Nenhum resultado encontrado.")).toBeVisible();
 await page.getByRole("button",{name:"Limpar busca"}).click();
 await page.getByRole("button",{name:"Próxima",exact:true}).click();
 await expect(page.getByText("Página 2 de 2")).toBeVisible();
 await page.getByRole("button",{name:"Mais ações"}).click();
 await page.getByRole("button",{name:"Editar demonstração"}).click();
 await expect(page.getByText("Editar selecionado.")).toBeVisible();
 await page.getByRole("tab",{name:"Atividade"}).click();
 await expect(page.getByRole("tabpanel",{name:"Atividade"})).toContainText("Histórico da demonstração.");
 await page.getByRole("button",{name:"Selecionar data"}).click();
 const dialog=page.getByRole("dialog",{name:"Calendário"});
 await expect(dialog).toBeVisible();
 await dialog.getByRole("button",{name:"Próximo mês"}).click();
 await expect(dialog.getByText("julho de 2030")).toBeVisible();
 await dialog.getByRole("button",{name:/12 de julho de 2030/}).click();
 await dialog.getByRole("button",{name:"Concluir seleção"}).click();
 await expect(page.getByText("Data escolhida: 2030-07-12")).toBeVisible();
});

test("modern image import previews local files and supports removal and validation",async({page})=>{
 test.skip(process.env.VERCEL_ENV!=="preview","Catalog requires preview environment");
 await page.goto("/dev/ui");
 await expect(page.locator('[data-foundation-ready="true"]')).toBeVisible();
 await expect(page.getByRole("button",{name:"Selecionar imagem"})).toBeVisible();
 const file=page.locator('input[type="file"]');
 const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAGUlEQVR4nGM0jN7IQApgIkn1qIZRDUNKAwD8EwFd9XGUFgAAAABJRU5ErkJggg==","base64");
 await file.setInputFiles({name:"exemplo.png",mimeType:"image/png",buffer:png});
 await expect(page.getByAltText("Prévia da imagem selecionada")).toBeVisible();
 await expect(page.getByText("Arquivo pronto para salvar: exemplo.png")).toBeVisible();
 await page.getByRole("button",{name:"Remover imagem"}).click();
 await expect(page.getByAltText("Prévia da imagem selecionada")).toHaveCount(0);
 await file.setInputFiles({name:"invalida.png",mimeType:"image/png",buffer:Buffer.from("fake")});
 await expect(page.getByText("O conteúdo da imagem não corresponde ao formato informado.")).toBeVisible();
 await page.getByRole("button",{name:"Toast de sucesso"}).click();
 await expect(page.getByText("Alterações salvas",{exact:true})).toBeVisible();
});

test("native time picker preserves exact minutes, bounds and form payload",async({page})=>{
 test.skip(process.env.VERCEL_ENV!=="preview","Catalog requires preview");
 await page.goto("/dev/ui");
 await expect(page.locator('[data-foundation-ready="true"]')).toBeVisible();
 const time=page.locator("#catalog-time");
 await expect(time).toHaveAttribute("type","time");
 await expect(time).toHaveAttribute("step","60");
 await expect(time).toHaveValue("12:00");
 await time.fill("08:00");
 expect(await time.evaluate(node=>(node as HTMLInputElement).checkValidity())).toBe(false);
 await page.getByRole("button",{name:"Salvar horário de exemplo"}).click();
 await expect(page.getByText("Horário enviado: nenhum")).toBeVisible();
 await time.fill("18:37");
 expect(await time.evaluate(node=>(node as HTMLInputElement).checkValidity())).toBe(true);
 await page.getByRole("button",{name:"Salvar horário de exemplo"}).click();
 await expect(page.getByText("Horário enviado: 18:37")).toBeVisible();
 await expect(page.locator('input[type="date"]')).toHaveCount(0);
 await expect(page.locator('input[type="time"]')).toHaveCount(1);
});


test("responsive sheet stays in scope and restores focus after cancellation",async({page},info)=>{
 test.skip(process.env.VERCEL_ENV!=="preview","Catalog requires preview");
 await page.setViewportSize(info.project.name==="desktop"?{width:1440,height:900}:{width:390,height:844});
 await page.goto("/dev/ui");
 await expect(page.locator('[data-foundation-ready="true"]')).toBeVisible();
 await page.getByRole("button",{name:"Escuro",exact:true}).click();
 const trigger=page.getByRole("button",{name:"Abrir filtros de exemplo"});
 await trigger.click();
 const sheet=page.getByRole("dialog",{name:"Filtros de exemplo"});
 await expect(sheet).toBeVisible();
 await expect(sheet).toHaveCSS("background-color","rgb(34, 37, 50)");
 await expect(sheet.getByRole("button",{name:"Cancelar",exact:true})).toBeFocused();
 const geometry=await sheet.evaluate(el=>{const r=el.getBoundingClientRect();return {right:r.right,bottom:r.bottom,width:r.width,viewport:document.body.getBoundingClientRect().right,height:innerHeight};});
 expect(Math.abs(geometry.right-geometry.viewport)).toBeLessThanOrEqual(2);
 expect(Math.abs(geometry.bottom-geometry.height)).toBeLessThanOrEqual(2);
 if(info.project.name==="desktop")expect(geometry.width).toBeLessThan(geometry.viewport);
 else expect(geometry.width).toBeCloseTo(geometry.viewport,0);
 const axe=await new AxeBuilder({page}).include('dialog[open]').withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
 expect(axe.violations.map(v=>v.id)).toEqual([]);
 await page.screenshot({path:info.outputPath("foundation-sheet-dark.png"),animations:"disabled"});
 await page.keyboard.press("Escape");
 await expect(sheet).not.toBeVisible();
 await expect(trigger).toBeFocused();
 await expect(page.getByText("Filtros de demonstração aplicados.")).toHaveCount(0);
 await trigger.click();
 await sheet.getByRole("button",{name:"Aplicar filtros"}).click();
 await expect(sheet).not.toBeVisible();
 await expect(trigger).toBeFocused();
 await expect(page.getByText("Filtros de demonstração aplicados.")).toBeVisible();
});
