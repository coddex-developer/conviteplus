import assert from "node:assert/strict";
import {test} from "vitest";
import {initialHelpArticles,helpCategories} from "@/lib/help-articles";
import {articleSchema} from "@/features/help/domain/article-schema";
import {searchHelp,helpCategory,relatedHelp,readingMinutes} from "@/lib/help-search";
import {splitHelpMarkdown} from "@/lib/help-markdown-format";

test("default articles have valid and unique stable addresses",()=>{
 assert.ok(initialHelpArticles.length>=40);
 assert.equal(new Set(initialHelpArticles.map(a=>a.slug)).size,initialHelpArticles.length);
 for(const article of initialHelpArticles){
  assert.ok(Object.hasOwn(helpCategories,article.category));
  assert.equal(articleSchema.safeParse(article).success,true,article.slug);
 }
 for(const slug of ["criar-meu-evento","publicacao-e-creditos","responder-convite","convite-invalido"])assert.ok(initialHelpArticles.some(a=>a.slug===slug));
 const slugs=new Set(initialHelpArticles.map(a=>a.slug));
 for(const article of initialHelpArticles)for(const match of article.body.matchAll(/\]\(\/ajuda\/([a-z0-9-]+)\)/g))assert.ok(slugs.has(match[1]),article.slug+" -> "+match[1]);
});
test("search accepts accents and synonyms and never exposes unpublished content",()=>{
 const all=[...initialHelpArticles,{...initialHelpArticles[0],slug:"draft-private",state:"draft"},{...initialHelpArticles[0],slug:"archived-private",state:"archived"}];
 assert.ok(searchHelp(all,"créditos").some(a=>a.slug==="publicacao-e-creditos"));
 assert.ok(searchHelp(all,"pwa","aplicativo").some(a=>a.slug==="instalar-ios"));
 assert.ok(searchHelp(all,"presenca").some(a=>a.slug==="responder-convite"));
 assert.ok(searchHelp(all,"","conta").every(a=>a.category==="conta"&&a.state==="published"));
 assert.ok(searchHelp(all,"").every(a=>a.state==="published"));
 assert.doesNotThrow(()=>searchHelp(all,"constructor __proto__"));
 assert.equal(helpCategory("__proto__"),"");
 assert.equal(helpCategory("financeiro"),"financeiro");
 const first=all[0];
 assert.ok(relatedHelp(all,first).every(a=>a.slug!==first.slug&&a.category===first.category&&a.state==="published"));
 assert.equal(readingMinutes(""),1);
});
test("table parsing preserves text and fenced code",()=>{
 const input="## Seção\n\n| Item | Valor |\n| --- | --- |\n| A | **B** |\n\nFim";
 const blocks=splitHelpMarkdown(input);
 assert.deepEqual(blocks.find(b=>b.kind==="table"),{kind:"table",headers:["Item","Valor"],rows:[["A","**B**"]]});
 assert.equal(splitHelpMarkdown("```md\n| Item | Valor |\n| --- | --- |\n| A | B |\n```").filter(b=>b.kind==="table").length,0);
});
test("editor metadata is optional for legacy clients and bounded for new clients",()=>{
 const old={slug:"exemplo",title:"Exemplo",summary:"Resumo do artigo.",body:"Conteúdo válido.",category:"perguntas",state:"draft"};
 assert.equal(articleSchema.safeParse(old).success,true);
 assert.equal(articleSchema.safeParse({...old,category:"financeiro",keywords:"saldo",featured:true,sortOrder:0}).success,true);
 assert.equal(articleSchema.safeParse({...old,sortOrder:-1}).success,false);
 assert.equal(articleSchema.safeParse({...old,featured:"true"}).success,false);
 assert.equal(articleSchema.safeParse({...old,category:"inventada"}).success,false);
});
