import Link from "next/link";
import { connection } from "next/server";
import { ArrowUpRight, Check, Coins, Crown } from "lucide-react";
import dbConnect from "@/lib/mongodb";
import { getBillingCatalog } from "@/lib/billing/catalog-service";
import { getMercadoPagoCheckout } from "@/lib/mercado-pago-checkout";
import { getPublicationCreditCost } from "@/lib/admin-settings";
import { formatBrl } from "@/lib/billing-display";
import { offerBenefits } from "@/lib/billing/offer-benefits";
import { PlanDescription } from "@/components/billing/plan-description";

export async function HomePlans(){
  await connection();
  try {
    await dbConnect();
    const catalog=await getBillingCatalog();
    const {availability}=await getMercadoPagoCheckout(catalog.mode);
    const cost=await getPublicationCreditCost();
    const groups=[{monthly:false,offers:catalog.packages,available:availability.package},{monthly:true,offers:catalog.monthly,available:availability.monthly}];
    if(!groups.some(group=>group.offers.length))return <p className="cp-home-notice">Ainda não há ofertas disponíveis. Você pode criar e personalizar seu convite gratuitamente.</p>;
    return <div className="cp-home-offers">
      {catalog.mode==="test"&&<p role="status" className="cp-home-notice">A contratação está no modo de teste.</p>}
      {groups.filter(group=>group.offers.length).map(({monthly,offers,available})=><section key={String(monthly)} className="cp-home-offer-group">
        <div className="cp-home-offer-title">{monthly?<Crown size={25}/>:<Coins size={25}/>}<div><h3>{monthly?"Assinaturas mensais":"Créditos avulsos"}</h3><p>{monthly?"Benefícios recorrentes conforme o plano.":"Pagamento único. "+cost+" "+(cost===1?"crédito":"créditos")+" por publicação avulsa."}</p></div></div>
        <div className="cp-home-offer-grid">{offers.map(plan=>{
          const params=new URLSearchParams({tipo:monthly?"mensal":"creditos",plano:String(plan._id)});
          const next="/organizador/assinatura/ofertas?"+params.toString();
          return <article key={String(plan._id)} className="cp-home-offer-card">
            <p className="cp-home-offer-tag">{monthly?"Assinatura":"Pacote avulso"}</p><h4>{plan.name}</h4>
            <p className="cp-home-price">{formatBrl(plan.priceCents)}<small>{monthly?"/mês":" pagamento único"}</small></p>
            <PlanDescription description={plan.description} rich={plan.descriptionRich}/>
            <ul>{offerBenefits(plan,monthly).map(feature=><li key={feature}><Check size={16}/><span>{feature}</span></li>)}</ul>
            {available?<Link href={"/entrar?next="+encodeURIComponent(next)} className="cp-home-primary">{monthly?"Escolher assinatura":"Comprar créditos"} <ArrowUpRight size={16}/></Link>:<p className="cp-home-notice">Contratação indisponível no momento.</p>}
          </article>;
        })}</div>
      </section>)}
    </div>;
  } catch {console.error("home_catalog_unavailable");return <p role="status" className="cp-home-notice">Não foi possível consultar os planos agora. <Link href="/entrar">Acesse sua conta para tentar novamente.</Link></p>;}
}
