import { helpCategories, type HelpArticle, type HelpCategory } from "@/lib/help-articles";

export function normalizeHelp(value:string){return value.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase().trim();}
const synonyms:Record<string,string[]> = {
  login:["acesso","entrar","autenticacao"], acesso:["login","entrar"], entrar:["login","acesso"],
  rsvp:["presenca","confirmacao"], presenca:["rsvp","confirmacao"], confirmacao:["rsvp","presenca"],
  pix:["pagamento"], mensalidade:["assinatura","plano"], assinatura:["mensalidade","plano"],
  celular:["aplicativo","android","ios"], app:["aplicativo","pwa"], pwa:["aplicativo","instalacao"],
  senha:["codigo","acesso"], email:["e-mail","codigo"], credito:["creditos","saldo"], creditos:["credito","saldo"],
  publicar:["publicacao","ativar"], publicacao:["publicar","validade"], convite:["convites"], convites:["convite"],
};
export function searchHelp(articles:HelpArticle[], query:string, category?:string){
  const terms=normalizeHelp(query).split(/\s+/).filter(Boolean).slice(0,12);
  return articles.filter(a=>a.state==="published"&&(!category||a.category===category)).map(a=>{
    const title=normalizeHelp(a.title),meta=normalizeHelp([a.summary,a.keywords??"",helpCategories[a.category]].join(" ")),body=normalizeHelp(a.body);
    let score=0;
    for(const term of terms){
      const variants=[term,...(Object.hasOwn(synonyms,term)?synonyms[term]:[])];
      const best=Math.max(...variants.map(v=>title.includes(v)?8:meta.includes(v)?4:body.includes(v)?1:0));
      if(!best)return {article:a,score:-1};
      score+=best;
    }
    if(terms.length&&title.includes(normalizeHelp(query)))score+=12;
    return {article:a,score};
  }).filter(x=>x.score>=0).sort((a,b)=>b.score-a.score||(a.article.sortOrder??100)-(b.article.sortOrder??100)||a.article.title.localeCompare(b.article.title,"pt-BR")).map(x=>x.article);
}
export function helpCategory(value:unknown):HelpCategory|""{return typeof value==="string"&&Object.hasOwn(helpCategories,value)?value as HelpCategory:"";}
export function relatedHelp(articles:HelpArticle[], current:HelpArticle){return searchHelp(articles,"",current.category).filter(a=>a.slug!==current.slug).slice(0,3);}
export function readingMinutes(body:string){return Math.max(1,Math.ceil(body.trim().split(/\s+/).filter(Boolean).length/200));}
