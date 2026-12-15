import assert from "node:assert/strict";
import { test } from "vitest";
import * as d from "@/lib/invitation-design";
test("old invitations retain defaults and round-trip visual options", () => {
  const legacy = d.invitationDesignForClient({ template:"onda-de-seda" });
  assert.equal(legacy.titleFont,"model"); assert.equal(legacy.dateDisplay,"date"); assert.equal(legacy.opening,"none");
  const updated = {...legacy,titleFont:"dancing",bodyFont:"lora",dateDisplay:"both",opening:"envelope",fireworksColor:"gold",effect:"magic",colors:{background:"#101010",card:"#202020",text:"#eeeeee",button:"#ffcc00"}};
  assert.deepEqual(d.invitationDesignForClient(JSON.parse(JSON.stringify(updated))),updated);
  assert.equal(d.invitationDesignSchema.safeParse({...updated,titleFont:"url(bad)"}).success,false);
});
test("all catalog templates and palettes validate; accent ink stays readable", () => {
  for(const t of d.INVITATION_TEMPLATE_CATALOG) {
    assert.equal(d.invitationDesignSchema.safeParse(d.designForTemplate(d.DEFAULT_INVITATION_DESIGN,t.id)).success,true);
  }
  for(const colors of Object.values(d.INVITATION_PALETTES)) assert.ok(d.invitationContrastRatio(d.invitationReadableInk(colors.button),colors.button)>=4.5);
});

test("all supported template, palette, effect and opening combinations preserve serialized design", () => {
  assert.equal(d.INVITATION_TEMPLATE_CATALOG.length, 48);
  const openings = d.INVITATION_OPENINGS;
  let checked = 0;
  for (const template of d.INVITATION_TEMPLATE_CATALOG) {
    const base = d.designForTemplate(d.DEFAULT_INVITATION_DESIGN, template.id);
    for (const [palette, colors] of Object.entries(d.INVITATION_PALETTES)) {
      for (const effect of d.INVITATION_EFFECTS) {
        for (const opening of openings) {
          const context = [template.id, palette, effect, opening].join("/");
          const serialized = JSON.parse(JSON.stringify({...base, colors, effect, opening}));
          const result = d.invitationDesignForClient(serialized);
          assert.ok(result, context);
          assert.deepEqual(JSON.parse(JSON.stringify(result)), serialized, context);
          checked++;
        }
      }
    }
  }
  assert.equal(checked, 48 * Object.keys(d.INVITATION_PALETTES).length * d.INVITATION_EFFECTS.length * openings.length);
});
test("legacy template identifiers remain readable with original defaults", () => {
  const mappings = {classic: ["casamento", "mel"], celebration: ["aniversario", "coral"], garden: ["cha-de-bebe", "salvia"]};
  for (const [template, [occasion, palette]] of Object.entries(mappings)) {
    const design = d.invitationDesignForClient({template});
    assert.ok(design, template);
    assert.equal(design.template, template);
    assert.equal(design.occasion, occasion);
    assert.deepEqual(design.colors, d.INVITATION_PALETTES[palette]);
    assert.equal(design.opening, "none");
    assert.equal(design.titleFont, "model");
  }
});

test("interactive themes are models, not occasions, with optional independent openings", () => {
  for (const [id,occasion,opening] of [["boteco-brasileiro","aniversario","can"],["noite-de-halloween","outros","pumpkin"]]) {
    const design=d.designForTemplate(d.DEFAULT_INVITATION_DESIGN,id);
    assert.equal(design.occasion,occasion);
    assert.equal(design.opening,opening);
    assert.equal(design.dateDisplay,"both");
    assert.equal(d.invitationDesignForClient({...design,opening:"none"}).opening,"none");
    assert.equal(d.invitationDesignForClient({...design,opening:"envelope"}).opening,"envelope");
  }
  assert.equal(d.INVITATION_OCCASIONS.length,9);
});

test("balloon opening can be saved with any existing visual model", () => {
  for(const template of d.INVITATION_TEMPLATE_CATALOG) {
    const design={...d.designForTemplate(d.DEFAULT_INVITATION_DESIGN,template.id),opening:"balloons"};
    assert.equal(d.invitationDesignForClient(JSON.parse(JSON.stringify(design))).opening,"balloons");
  }
  assert.equal(d.invitationDesignForClient({template:"poster-neon"}).opening,"none");
});

test("Christmas is a model, not an occasion; independent opening/background combinations persist",()=>{
  const christmas=d.designForTemplate(d.DEFAULT_INVITATION_DESIGN,"natal-encantado");
  assert.equal(christmas.opening,"christmas-star");
  assert.equal(christmas.backgroundMotion,"snow-gold");
  assert.equal(christmas.occasion,"encontro");
  assert.equal(d.INVITATION_OCCASIONS.length,9);
  for(const template of d.INVITATION_TEMPLATE_CATALOG){
    for(const backgroundMotion of d.INVITATION_BACKGROUND_MOTIONS){
      const customized={...d.designForTemplate(d.DEFAULT_INVITATION_DESIGN,template.id),opening:"christmas-star",backgroundMotion};
      assert.equal(d.invitationDesignForClient(customized).opening,"christmas-star");
      assert.equal(d.invitationDesignForClient(customized).backgroundMotion,backgroundMotion);
    }
  }
  const customized={...christmas,opening:"balloons",backgroundMotion:"none",effect:"none",dateDisplay:"date"};
  const switched=d.designForTemplate(customized,"boteco-brasileiro",true);
  assert.equal(switched.opening,"balloons");
  assert.equal(switched.backgroundMotion,"none");
  assert.equal(switched.effect,"none");
  assert.equal(switched.dateDisplay,"date");
  assert.equal(d.invitationDesignForClient({template:"classic"}).backgroundMotion,"none");
  assert.equal(d.invitationDesignSchema.safeParse({...christmas,backgroundMotion:"unsupported"}).success,false);
});

test("child catalog filters, original assets and backwards compatibility", () => {
  const girls = d.studioCatalogTemplates("infantil-menina", "festa-infantil");
  const boys = d.studioCatalogTemplates("infantil-menino", "festa-infantil");
  for (const id of ["princesa-real","sereia-encantada","jardim-das-fadas","unicornio-magico","fazendinha-musical"]) {
    const item = girls.find(t => t.id === id);
    assert.ok(item, id);
    assert.match(item.photo, /^\/invite-assets\/infantil\/.+\.svg$/);
    assert.ok(item.modelTitleFont);
    const design = d.designForTemplate(d.DEFAULT_INVITATION_DESIGN, id);
    assert.equal(d.invitationDesignForClient(JSON.parse(JSON.stringify(design))).template,id);
  }
  assert.ok(boys.some(t => t.id === "fazendinha-musical"));
  assert.ok(!boys.some(t => t.id === "princesa-real"));
  assert.equal(new Set(d.studioCatalogTemplates("all","outros").map(t=>t.id)).size,d.studioCatalogTemplates("all","outros").length);
  const original = girls[0];
  assert.equal(d.curateInvitationTemplates([original,{...original,palette:"rosa"}]).length,1);
  assert.ok(d.invitationDesignForClient({template:"memorias-polaroid"}));
});

test("premium redesigns replace gallery entries without mutating published identifiers", () => {
  const ids = [["onda-de-seda","onda-de-seda-v2","cinema"],["retrato-em-arco","retrato-em-arco-v2","arch"],["votos-editoriais","votos-editoriais-v2","editorial"],["jardim-emoldurado","jardim-emoldurado-v2","botanical"],["retrato-dividido","retrato-dividido-v2","collage"],["colo-de-nuvem","colo-de-nuvem-v2","cloud"],["janela-do-quarto","janela-do-quarto-v2","nursery"],["primeiro-capitulo","primeiro-capitulo-v2","storybook"],["dois-palpites","dois-palpites-v2","duet"],["envelope-surpresa","envelope-surpresa-v2","letter"],["dois-lados-da-historia","dois-lados-da-historia-v2","worlds"]];
  const all = d.studioCatalogTemplates("all","outros");
  const editions = new Set();
  for (const [oldId,newId,edition] of ids) {
    const old = d.getInvitationTemplate(oldId), fresh = d.getInvitationTemplate(newId);
    assert.equal(old.collectionEdition,undefined);
    assert.equal(fresh.collectionEdition,edition);
    assert.equal(fresh.replaces,oldId);
    assert.equal(fresh.occasion,old.occasion);
    assert.ok(!all.some(t=>t.id===oldId));
    assert.ok(all.some(t=>t.id===newId));
    assert.ok(d.studioCatalogTemplates("recommended",old.occasion,oldId).some(t=>t.id===oldId));
    const customized = {...d.designForTemplate(d.DEFAULT_INVITATION_DESIGN,newId),titleFont:"geist",bodyFont:"lora",colors:{background:"#222222",card:"#ffffff",text:"#111111",button:"#333333"}};
    assert.deepEqual(d.invitationDesignForClient(JSON.parse(JSON.stringify(customized))),customized);
    editions.add(edition);
  }
  assert.equal(editions.size,11);
  assert.equal(d.studioCatalogTemplates("recommended","casamento").length,5);
  assert.equal(d.studioCatalogTemplates("recommended","cha-de-bebe").length,3);
  assert.equal(d.studioCatalogTemplates("recommended","cha-revelacao").length,3);
});

test("Galinha Pintadinha has two distinct editable girls catalog models", () => {
  const ids = ["galinha-pintadinha-quintal", "galinha-pintadinha-bolo"];
  const models = ids.map(id => d.getInvitationTemplate(id));
  assert.equal(new Set(models.map(item => item.collectionEdition)).size,2);
  assert.equal(new Set(models.map(item => item.photo)).size,2);
  for (const item of models) {
    assert.equal(item.theme,"Galinha Pintadinha");
    assert.ok(d.studioCatalogTemplates("infantil-menina","festa-infantil").some(t=>t.id===item.id));
    assert.ok(!d.studioCatalogTemplates("infantil-menino","festa-infantil").some(t=>t.id===item.id));
    const custom = {...d.designForTemplate(d.DEFAULT_INVITATION_DESIGN,item.id),subtitle:"3 aninhos",message:"Minha festa",titleFont:"geist",colors:{background:"#eeeeff",card:"#ffffff",text:"#181818",button:"#334455"}};
    assert.deepEqual(d.invitationDesignForClient(JSON.parse(JSON.stringify(custom))),JSON.parse(JSON.stringify(custom)));
  }
});


test("Pintadinha portrait never replaces the character artwork, including legacy assets", () => {
  for (const id of ["galinha-pintadinha-quintal", "galinha-pintadinha-bolo"]) {
    const template = d.getInvitationTemplate(id);
    assert.equal(d.pintadinhaPortrait(template, ""), null);
    assert.equal(d.pintadinhaPortrait(template, template.photo), null);
    assert.equal(d.pintadinhaPortrait(template, template.photo.replace(/\.webp$/, ".svg")), null);
    assert.equal(d.pintadinhaPortrait(template, "/invite-assets/casal.jpg"), null);
    assert.equal(d.pintadinhaPortrait(template, "https://example.test/child.jpg"), "https://example.test/child.jpg");
    assert.equal(d.pintadinhaPortrait(template, "data:image/jpeg;base64,example"), "data:image/jpeg;base64,example");
    assert.ok(template.photo.endsWith(".webp"));
  }
  assert.equal(d.pintadinhaPortrait(d.getInvitationTemplate("classic"), "https://example.test/child.jpg"), null);
});

test("Spider-Man uses a fixed illustration and editable boys invitation", () => {
  const id = "spider-man-aventura";
  const model = d.getInvitationTemplate(id);
  assert.equal(model.theme, "Homem-Aranha");
  assert.equal(model.occasion, "festa-infantil");
  assert.ok(d.studioCatalogTemplates("infantil-menino", "festa-infantil").some(t => t.id === id));
  assert.ok(!d.studioCatalogTemplates("infantil-menina", "festa-infantil").some(t => t.id === id));
  assert.equal(d.hasFixedChildThemeArt(model), true);
  assert.equal(d.pintadinhaPortrait(model, model.photo), null);
  assert.equal(d.pintadinhaPortrait(model, "https://example.com/portrait.jpg"), "https://example.com/portrait.jpg");
  const updated = {...d.designForTemplate(d.DEFAULT_INVITATION_DESIGN,id),ageValue:6,ageUnit:"years",message:"Uma aventura especial!"};
  assert.deepEqual(d.invitationDesignForClient(JSON.parse(JSON.stringify(updated))),updated);
});
