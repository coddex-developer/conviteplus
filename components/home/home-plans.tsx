import Link from "next/link";
import Image from "next/image";
import { cache } from "react";
import { connection } from "next/server";
import { ArrowUpRight, Check, Coins, Crown } from "lucide-react";
import dbConnect from "@/lib/mongodb";
import { getBillingCatalog } from "@/lib/billing/catalog-service";
import { getMercadoPagoCheckout } from "@/lib/mercado-pago-checkout";
import { getPublicationCreditCost } from "@/lib/admin-settings";
import { formatBrl } from "@/lib/billing-display";
import { offerBenefits } from "@/lib/billing/offer-benefits";
import { PlanDescription } from "@/components/billing/plan-description";

const getHomeOffers=cache(async()=>{
  await connection();
  try {
    await dbConnect();
    const catalog=await getBillingCatalog();
    if(!catalog.packages.length&&!catalog.monthly.length)return null;
    const {availability}=await getMercadoPagoCheckout(catalog.mode);
    const cost=await getPublicationCreditCost();
    const groups=[{monthly:false,offers:catalog.packages,available:availability.package},{monthly:true,offers:catalog.monthly,available:availability.monthly}];
    return {catalog,cost,groups:groups.filter(group=>group.offers.length>0)};
  }catch{console.error("home_catalog_unavailable");return null;}
});
// The plan name determines the presentation only; pricing and entitlements stay in the catalog.
function monthlyPlanTier(name: string): "bronze" | "silver" | "gold" | "standard" {
  const normalized = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (/\b(bronze)\b/.test(normalized)) return "bronze";
  if (/\b(prata|silver)\b/.test(normalized)) return "silver";
  if (/\b(ouro|gold)\b/.test(normalized)) return "gold";
  return "standard";
}
export async function HomePlanLink(){
  return (await getHomeOffers())?<a href="#planos">Planos</a>:null;
}
export async function HomePlans(){
  const data=await getHomeOffers();
  if(!data)return null;
  const {catalog,cost,groups}=data;
  return <section id="planos" className="cp-home-section cp-home-plans" aria-labelledby="home-plans-title"><div className="cp-home-wrap">
      <p className="cp-home-kicker">Sua escolha, seu momento</p><h2 id="home-plans-title" className="cp-home-heading">Crie primeiro. <em>Decida depois.</em></h2>
      <p className="cp-home-lead">Comece gratuitamente. Conheça as ofertas disponíveis para publicar seus convites.</p>
      <div className="cp-home-offers" data-group-count={groups.length}>
      {catalog.mode==="test"&&<p role="status" className="cp-home-notice">A contratação está no modo de teste.</p>}
      {groups.map(({monthly,offers,available})=><section key={String(monthly)} className="cp-home-offer-group">
        <div className="cp-home-offer-title">{monthly?<Crown size={25}/>:<Coins size={25}/>}<div><h3>{monthly?"Assinaturas mensais":"Créditos avulsos"}</h3><p>{monthly?"Benefícios recorrentes conforme o plano.":"Pagamento único. "+cost+" "+(cost===1?"crédito":"créditos")+" por publicação avulsa."}</p></div></div>
        <div className="cp-home-offer-grid">{offers.map(plan=>{
          const params=new URLSearchParams({tipo:monthly?"mensal":"creditos",plano:String(plan._id)});
          const next="/organizador/assinatura/ofertas?"+params.toString();
          const tier = monthly ? monthlyPlanTier(plan.name) : "standard";
          return <article key={String(plan._id)} className="cp-home-offer-card" data-plan-tier={tier}>
            {tier !== "standard" && <div className="cp-home-plan-art"><Image src={`/images/brand/plan-${tier}.svg`} width={256} height={200} alt="" unoptimized /></div>}
            <p className="cp-home-offer-tag">{monthly?"Assinatura":"Pacote avulso"}</p><h4>{plan.name}</h4>
            <p className="cp-home-price">{formatBrl(plan.priceCents)}<small>{monthly?"/mês":" pagamento único"}</small></p>
            <PlanDescription description={plan.description} rich={plan.descriptionRich}/>
            <ul>{offerBenefits(plan,monthly).map(feature=><li key={feature}><Check size={16}/><span>{feature}</span></li>)}</ul>
            {available?<Link href={"/entrar?next="+encodeURIComponent(next)} className="cp-home-primary">{monthly?"Escolher assinatura":"Comprar créditos"} <ArrowUpRight size={16}/></Link>:<p className="cp-home-notice">Contratação indisponível no momento.</p>}
          </article>;
        })}</div>
      </section>)}
    </div></div></section>;
}
