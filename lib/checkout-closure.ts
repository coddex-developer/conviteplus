import {randomUUID} from "node:crypto";
import type {Types} from "mongoose";
import {z} from "zod";
import {mercadoPagoRequest} from "@/lib/mercado-pago";
import {getMercadoPagoCheckout} from "@/lib/mercado-pago-checkout";
import {recurringAgreement} from "@/lib/mercado-pago-reconciliation";
import CheckoutOrderDB,{type CheckoutOrder} from "@/models/CheckoutOrderDB";
import CheckoutChargeDB from "@/models/CheckoutChargeDB";

const cancellable: CheckoutOrder["paymentState"][] = ["checkout_created", "awaiting_payment", "reconciliation_required", "expired", "rejected"];
const searchPage = z.object({ results: z.array(z.unknown()), paging: z.object({ total: z.number() }).optional() });
const preference = z.object({
  id: z.string(), external_reference: z.string(), collector_id: z.union([z.number(), z.string()]).transform(String),
  expires: z.boolean().optional(), expiration_date_to: z.string().nullish(),
});
const safeId = /^[a-zA-Z0-9_-]{1,150}$/;
const preferencePage = z.object({ elements: z.array(z.unknown()), total: z.number().int().nonnegative(), next_offset: z.number().int().nonnegative().nullish() });
const subscriptionPage = z.object({ results: z.array(z.unknown()), paging: z.object({total:z.number().int().nonnegative(),offset:z.number().int().nonnegative().optional()}) });
const referenceEntry = z.object({id:z.union([z.number(),z.string()]).transform(String),external_reference:z.union([z.string(),z.number()]).nullish()});

// Preferences and subscriptions have different pagination/response contracts.
// Search subscriptions by the original payer, never by the mutable plan name.
async function findResource(order:CheckoutOrder,orderId:string,lookup:(path:string)=>Promise<unknown>,searchOnly=false){
  if(!searchOnly&&order.providerResourceId)return order.providerResourceId;
  if(!searchOnly&&order.checkoutUrl){
    try{
      const url=new URL(order.checkoutUrl);
      const id=url.searchParams.get(order.kind==="monthly"?"preapproval_id":"pref_id");
      if(id&&safeId.test(id))return id; // full provider identity is checked before any mutation
    }catch{/* Legacy URL; search using the stored reference. */}
  }
  const ids=new Set<string>();
  let offset=0;
  for(let page=0;page<5;page++){
    const query=new URLSearchParams({limit:"50",offset:String(offset)});
    if(order.kind==="monthly"){
      if(order.payerEmail)query.set("payer_email",order.payerEmail);
    }else query.set("external_reference",orderId);
    const raw=await lookup((order.kind==="monthly"?"/preapproval/search?":"/checkout/preferences/search?")+query);
    let rows:unknown[],total:number;
    if(order.kind==="monthly"){
      const data=subscriptionPage.parse(raw);
      if(data.paging.offset!==undefined&&data.paging.offset!==offset)throw Error("Subscription pagination mismatch");
      rows=data.results;total=data.paging.total;
    }else{
      const data=preferencePage.parse(raw);
      rows=data.elements;total=data.total;
      if(data.next_offset!=null&&offset+rows.length<total&&data.next_offset!==offset+rows.length)throw Error("Preference pagination mismatch");
    }
    for(const raw of rows){
      const entry=referenceEntry.parse(raw);
      if(!safeId.test(entry.id))throw Error("Invalid provider resource ID");
      // Preference search may omit the external reference from its summary.
      // Confirm it using the actual resource rather than misclassify it as absent.
      const reference=entry.external_reference??referenceEntry.parse(await lookup(
        (order.kind==="monthly"?"/preapproval/":"/checkout/preferences/")+encodeURIComponent(entry.id)
      )).external_reference;
      if(String(reference)===orderId)ids.add(entry.id);
    }
    if(ids.size>1)throw Error("Multiple checkout resources");
    offset+=rows.length;
    if(offset>=total)return [...ids][0]??null;
    if(!rows.length)throw Error("Incomplete checkout search");
  }
  throw Error("Checkout search pagination limit");
}

class ProviderResourceMissing extends Error {}

type CloseResult = {closed:true} | {closed:false;message:string;notFound?:boolean};
function blocked(message = "Ainda não foi possível confirmar o encerramento da tentativa anterior com o Mercado Pago. Confira novamente antes de comprar."): CloseResult {
  return {closed:false,message};
}

export function checkoutDeadlinePassed(order:{checkoutExpiresAt?:Date|null;paymentState:string},now=Date.now()){
  return order.paymentState==="expired" || Boolean(order.checkoutExpiresAt && order.checkoutExpiresAt.getTime()<=now);
}

/** Close only unpaid attempts. A never-issued abandoned checkout may release
 * its local slot without claiming that its remote cancellation was confirmed;
 * reconciliation retains and retries the original record. */
export async function closeUnpaidCheckout(orderId:string,organizationId:Types.ObjectId,expiredOnly=false,replaceUnissued=false):Promise<CloseResult>{
  const filter={_id:orderId,organizationId};
  try {
    const order = await CheckoutOrderDB.findOne(filter).lean();
    if (!order) return {closed:false,message:"Pedido não encontrado.",notFound:true};
    if (order.paymentState==="canceled" && !order.monthlySlot && !order.checkoutSlot) return {closed:true};
    if (expiredOnly && !checkoutDeadlinePassed(order) && order.paymentState!=="canceled" && order.providerSubscriptionState!=="cancelled") return blocked("A compra anterior ainda está dentro do prazo.");
    if ((!cancellable.includes(order.paymentState) && order.paymentState!=="canceled") || order.packagePaidBy) return blocked("Este pedido possui um pagamento em análise ou concluído. Acompanhe a compra.");
    if (order.checkoutState === "opening" && Date.now() - order.createdAt.getTime() < 60_000) return blocked("O checkout ainda está sendo criado. Aguarde um momento.");
    if(order.providerSubscriptionState&&!["pending","cancelled","canceled"].includes(order.providerSubscriptionState))return blocked("Existe uma autorização ou cobrança anterior que precisa ser concluída.");
    const abandonedUnissued=!order.providerResourceId&&!order.checkoutUrl&&order.checkoutState!=="ready"&&
      Date.now()-order.createdAt.getTime()>=30*60*1000;
    async function supersedeUnissued():Promise<CloseResult>{
      if(!replaceUnissued||!abandonedUnissued)return blocked();
      await assertNoCharge();
      const updated=await CheckoutOrderDB.updateOne({...filter,paymentState:{$in:cancellable},packagePaidBy:null,checkoutState:{$in:["opening","uncertain"]},providerResourceId:{$in:[null,""]},checkoutUrl:{$in:[null,""]},providerSubscriptionState:{$in:[null,"","pending","cancelled","canceled"]},updatedAt:order!.updatedAt},{
        $set:{supersededAt:new Date(),paymentState:"reconciliation_required"},
        $unset:{monthlySlot:1,checkoutSlot:1},
      });
      return updated.matchedCount?{closed:true}:blocked("A compra anterior mudou de estado. Tente novamente.");
    }
    await assertNoCharge();
    const { connection } = await getMercadoPagoCheckout(order.mode);
    if (!connection || connection.collectorId !== order.collectorId) return await supersedeUnissued();
    const token = connection.token;
    async function lookup(path: string, init?: RequestInit) {
      const response = await mercadoPagoRequest(path, token, init, init?.method === "PUT" ? randomUUID() : undefined);
      if(response.status===404)throw new ProviderResourceMissing();
      if (!response.ok) throw new Error("Provider verification failed");
      return response.json();
    }
    async function assertNoCharge() {
      const charge = await CheckoutChargeDB.exists({ checkoutId: order!._id, organizationId,
        status: { $nin: ["rejected", "cancelled", "canceled"] } });
      if (charge) throw new Error("Charge exists");
    }

    let resource:string|null;
    try{resource=await findResource(order,orderId,lookup);}
    catch{return await supersedeUnissued();}
    if(!resource){
      // No provider resource exists in a complete search. A previously issued
      // link is not treated as absent; it must be confirmed closed remotely.
      if(order.checkoutUrl||order.providerResourceId||(!abandonedUnissued&&order.checkoutState==="opening"))return blocked("Não foi possível confirmar o encerramento do link de pagamento anterior.");
      if(order.kind==="package"){
        const query=new URLSearchParams({external_reference:orderId,limit:"20",sort:"date_created",criteria:"desc"});
        const payments=searchPage.parse(await lookup("/v1/payments/search?"+query));
        if((payments.paging?.total??0)>payments.results.length||payments.results.some(raw=>{
          const p=z.object({external_reference:z.string(),status:z.string()}).parse(raw);
          return p.external_reference!==orderId||!["rejected","cancelled","canceled"].includes(p.status);
        }))return blocked("Existe um pagamento anterior que precisa ser concluído.");
      }
      // Old preference searches cover only the last 90 days. Leave unresolved
      // unissued records to reconciliation rather than assert remote cancellation.
      if(order.kind==="package"&&Date.now()-order.createdAt.getTime()>90*86400000)return await supersedeUnissued();
      await assertNoCharge();
      const updated=await CheckoutOrderDB.updateOne({...filter,paymentState:{$in:[...cancellable,"canceled"]},packagePaidBy:null,providerResourceId:{$in:[null,""]},checkoutUrl:{$in:[null,""]},updatedAt:order.updatedAt},{
        $set:{paymentState:"canceled",checkoutExpiresAt:new Date()},
        $unset:{monthlySlot:1,checkoutSlot:1,checkoutUrl:1},
      });
      return updated.matchedCount?{closed:true}:blocked();
    }
    if (!safeId.test(resource)) return blocked();
    const resourcePath = (order.kind === "monthly" ? "/preapproval/" : "/checkout/preferences/") + encodeURIComponent(resource);
    let detail:unknown;
    try{detail=await lookup(resourcePath);}
    catch(error){
      if(!(error instanceof ProviderResourceMissing)||!checkoutDeadlinePassed(order))return blocked();
      // A 404 alone is not enough: a legacy resource may have moved or the
      // previous identifier may be wrong. Verify the complete reference search.
      if(await findResource(order,orderId,lookup,true))return blocked();
      if(order.kind==="monthly"){
        const invoices=subscriptionPage.parse(await lookup("/authorized_payments/search?"+new URLSearchParams({preapproval_id:resource,limit:"20"})));
        if(invoices.results.length||invoices.paging.total!==0)return blocked("Existe uma cobrança de assinatura anterior.");
      }
      const payments=subscriptionPage.parse(await lookup("/v1/payments/search?"+new URLSearchParams({external_reference:orderId,limit:"20"})));
      if(payments.paging.total>payments.results.length||payments.results.some(raw=>{
        const p=z.object({external_reference:z.string(),status:z.string()}).parse(raw);
        return p.external_reference!==orderId||!["rejected","cancelled","canceled"].includes(p.status);
      }))return blocked("Existe um pagamento anterior.");
      await assertNoCharge();
      const updated=await CheckoutOrderDB.updateOne({...filter,paymentState:{$in:[...cancellable,"canceled"]},packagePaidBy:null,updatedAt:order.updatedAt},{
        $set:{paymentState:"canceled",checkoutExpiresAt:new Date(),providerResourceId:resource,...(order.kind==="monthly"?{providerSubscriptionState:"cancelled"}:{})},
        $unset:{monthlySlot:1,checkoutSlot:1,checkoutUrl:1},
      });
      return updated.matchedCount?{closed:true}:blocked();
    }

    if (order.kind === "monthly") {
      function verified(raw: unknown) {
        const a = recurringAgreement.parse(raw);
        if (a.id !== resource || a.external_reference !== orderId || a.collector_id !== order!.collectorId ||
          a.auto_recurring.currency_id !== order!.currency || a.auto_recurring.frequency !== 1 ||
          a.auto_recurring.frequency_type !== "months" || Math.round(a.auto_recurring.transaction_amount * 100) !== order!.amountCents)
          throw new Error("Agreement mismatch");
        return a;
      }
      async function assertNoInvoice() {
        const query = new URLSearchParams({ preapproval_id: resource!, limit: "20" });
        const invoices = searchPage.parse(await lookup("/authorized_payments/search?" + query));
        if (invoices.results.length || (invoices.paging?.total ?? 0) > 0) throw new Error("Invoice exists");
      }
      const agreement = verified(detail);
      if(!order.providerResourceId)await CheckoutOrderDB.updateOne({...filter,providerResourceId:{$in:[null,""]}},{$set:{providerResourceId:resource,providerSubscriptionState:agreement.status,providerSubscriptionUpdatedAt:agreement.last_modified}});
      if (!["pending", "cancelled", "canceled"].includes(agreement.status)) return blocked("A assinatura já foi autorizada ou está sendo processada. Acompanhe a compra.");
      await assertNoInvoice();
      if (agreement.status === "pending") {
        await lookup(resourcePath, { method: "PUT", body: JSON.stringify({ status: "cancelled" }) });
      }
      const confirmed = verified(await lookup(resourcePath));
      if (!["cancelled", "canceled"].includes(confirmed.status)) return blocked();
      await assertNoInvoice();
    } else {
      function verified(raw: unknown) {
        const p = preference.parse(raw);
        if (p.id !== resource || p.external_reference !== orderId || p.collector_id !== order!.collectorId) throw new Error("Preference mismatch");
        return p;
      }
      function expired(p: z.infer<typeof preference>) {
        return p.expires === true && !!p.expiration_date_to && Date.parse(p.expiration_date_to) <= Date.now();
      }
      async function assertNoPayment() {
        const query = new URLSearchParams({ external_reference: orderId, limit: "20", sort:"date_created", criteria:"desc" });
        const payments = searchPage.parse(await lookup("/v1/payments/search?" + query));
        if ((payments.paging?.total ?? 0) > payments.results.length) throw new Error("Payment search incomplete");
        for (const raw of payments.results) {
          const p = z.object({ external_reference: z.string(), status: z.string() }).parse(raw);
          if (p.external_reference !== orderId || !["rejected", "cancelled", "canceled"].includes(p.status)) throw new Error("Payment exists");
        }
      }
      const current = verified(detail);
      if(!order.providerResourceId)await CheckoutOrderDB.updateOne({...filter,providerResourceId:{$in:[null,""]}},{$set:{providerResourceId:resource}});
      await assertNoPayment();
      if (!expired(current)) {
        await lookup(resourcePath, { method: "PUT", body: JSON.stringify({
          expires: true, expiration_date_from: new Date(order.createdAt.getTime() - 60_000).toISOString(),
          expiration_date_to: new Date().toISOString(),
        }) });
      }
      if (!expired(verified(await lookup(resourcePath)))) return blocked();
      await assertNoPayment();
    }
    await assertNoCharge();
    const updated = await CheckoutOrderDB.updateOne({ ...filter, paymentState: { $in: [...cancellable,"canceled"] }, packagePaidBy: null, ...(expiredOnly && order.paymentState!=="expired" && order.paymentState!=="canceled" && order.providerSubscriptionState!=="cancelled"?{checkoutExpiresAt:{$lte:new Date()}}:{}) }, {
      $set: { paymentState: "canceled", providerResourceId: resource, checkoutExpiresAt: new Date(),
        ...(order.kind === "monthly" ? { providerSubscriptionState: "cancelled" } : {}) },
      $unset: { monthlySlot: 1, checkoutSlot: 1, checkoutUrl: 1 },
    });
    if (!updated.matchedCount) return blocked("O estado da compra mudou. Atualize o pedido antes de continuar.");
    return {closed:true};
  } catch {
    return blocked();
  }
}

