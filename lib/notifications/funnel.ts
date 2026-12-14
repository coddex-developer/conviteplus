import type { Types } from "mongoose";
import dbConnect from "@/lib/mongodb";
import { enqueueNotification, getNotificationSettings } from "@/lib/notifications/outbox";
import CheckoutChargeDB from "@/models/CheckoutChargeDB";
import CheckoutOrderDB from "@/models/CheckoutOrderDB";
import EventDB from "@/models/EventDB";
import SubscriptionDB from "@/models/SubscriptionDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import UserDB from "@/models/UserDB";

const BATCH = 200;
const minutes = (value: number) => value * 60_000;

async function ownersByOrganization(organizationIds: (Types.ObjectId | string)[]) {
  const rows = await OrganizationMemberDB.find({ organizationId: { $in: organizationIds }, role: "owner", active: true })
    .select("organizationId userId").lean<Array<{organizationId:Types.ObjectId;userId:Types.ObjectId}>>();
  return new Map<string,Types.ObjectId>(rows.map((row) => [String(row.organizationId), row.userId]));
}

function isComplete(event: Record<string, unknown>) {
  return ["eventName", "dateOfEvent", "timeOfEvent", "addressOfEvent", "city", "state"].every((key) => Boolean(event[key]));
}

/**
 * Procura marcos reais da jornada e agenda mensagens do funil. Cada agendamento é idempotente por conta/evento/pedido;
 * as condições são revalidadas no momento do envio, então um agendamento obsoleto é cancelado e não enviado.
 */
export async function scheduleFunnelNotifications(now = new Date()) {
  await dbConnect();
  const mode = "production" as const;
  const settings = await getNotificationSettings();
  const counts: Record<string, number> = {};
  const count = (type: string, created: boolean) => { if (created) counts[type] = (counts[type] ?? 0) + 1; };

  if (settings.signup_no_invite.enabled) {
    const users = await UserDB.find({
      role: "organizer", active: true, marketingOptOutAt:null, emailVerifiedAt:{$ne:null},
      createdAt: { $lte: new Date(now.getTime() - minutes(settings.signup_no_invite.delayMinutes)), $gte: new Date(now.getTime() - 14 * 86_400_000) },
    }).select("_id").sort({_id:-1}).limit(BATCH).lean<Array<{_id:Types.ObjectId}>>();
    for (const user of users) {
      const memberships = await OrganizationMemberDB.find({ userId: user._id, active: true }).select("organizationId").lean<Array<{organizationId:Types.ObjectId}>>();
      if (!memberships.length || await EventDB.exists({ organizationId: { $in: memberships.map((row) => row.organizationId) } })) continue;
      count("signup_no_invite", await enqueueNotification({
        type: "signup_no_invite", recipientUserId: user._id, mode, delayMinutes: 0,
        organizationId: memberships[0]?.organizationId, dedupeKey: `signup_no_invite:${user._id}`,
      }));
    }
  }

  const draftDelay = Math.min(settings.draft_abandoned.delayMinutes, settings.ready_not_published.delayMinutes);
  if (settings.draft_abandoned.enabled || settings.ready_not_published.enabled) {
    const drafts = await EventDB.find({
      archivedAt: null, published: false, $or: [{ billingGrant: null }, { billingGrant: { $exists: false } }],
      updatedAt: { $lte: new Date(now.getTime() - minutes(draftDelay)), $gte: new Date(now.getTime() - 14 * 86_400_000) },
    }).select("organizationId eventName dateOfEvent timeOfEvent addressOfEvent city state updatedAt").sort({updatedAt:-1}).limit(BATCH).lean<Array<{_id:Types.ObjectId;organizationId:Types.ObjectId;eventName:string;dateOfEvent:string;timeOfEvent:string;addressOfEvent:string;city:string;state:string;updatedAt:Date}>>();
    const owners = await ownersByOrganization(drafts.map((event) => event.organizationId));
    for (const event of drafts) {
      const owner = owners.get(String(event.organizationId));
      if (!owner) continue;
      const type = isComplete(event as unknown as Record<string, unknown>) ? "ready_not_published" : "draft_abandoned";
      if (!settings[type].enabled || now.getTime() - event.updatedAt.getTime() < minutes(settings[type].delayMinutes)) continue;
      count(type, await enqueueNotification({
        type, recipientUserId: owner, organizationId: event.organizationId, eventId: event._id, mode, delayMinutes: 0,
        payload: { eventId: String(event._id), eventName: event.eventName, eventUpdatedAt: event.updatedAt.toISOString() }, dedupeKey: `${type}:${event._id}`,
      }));
    }
  }

  const orderWindow = { $gte: new Date(now.getTime() - 2 * 86_400_000) };
  if (settings.checkout_abandoned.enabled) {
    const orders = await CheckoutOrderDB.find({
      mode, paymentState: { $in: ["awaiting_payment", "checkout_created"] },
      lastReconciliationAt: { $gte: new Date(now.getTime()-26*3600000) },
      createdAt: { $lte: new Date(now.getTime() - minutes(settings.checkout_abandoned.delayMinutes)), ...orderWindow },
    }).select("organizationId buyerId planName amountCents").limit(BATCH).lean();
    for (const order of orders) {
      count("checkout_abandoned", await enqueueNotification({
        type: "checkout_abandoned", recipientUserId: order.buyerId, organizationId: order.organizationId, orderId: order._id, mode, delayMinutes: 0,
        payload: { planName: order.planName, amountCents: order.amountCents, orderId: String(order._id) }, dedupeKey: `checkout_abandoned:${order._id}`,
      }));
    }
  }

  if (settings.payment_processing_delayed.enabled) {
    const orders = await CheckoutOrderDB.find({
      mode, paymentState: "processing",
      updatedAt: { $lte: new Date(now.getTime() - minutes(settings.payment_processing_delayed.delayMinutes)), ...orderWindow },
    }).select("organizationId buyerId planName amountCents").limit(BATCH).lean();
    for (const order of orders) {
      count("payment_processing_delayed", await enqueueNotification({
        type: "payment_processing_delayed", recipientUserId: order.buyerId, organizationId: order.organizationId, orderId: order._id, mode, delayMinutes: 0,
        payload: { planName: order.planName, amountCents: order.amountCents, orderId: String(order._id) }, dedupeKey: `processing_delayed:${order._id}`,
      }));
    }
  }

  if (settings.subscription_expiring.enabled) {
    const horizon = new Date(now.getTime()+minutes(settings.subscription_expiring.delayMinutes));
    const rows=await SubscriptionDB.find({revokedAt:null,status:{$in:["active","cancellation_scheduled"]},expiresAt:{$gt:now,$lte:horizon}}).select("organizationId planName expiresAt startedAt").limit(BATCH).lean();
    const owners=await ownersByOrganization(rows.map(row=>row.organizationId));
    for(const row of rows){
      const owner=owners.get(String(row.organizationId));
      if(!owner||!(await CheckoutChargeDB.exists({organizationId:row.organizationId,mode:"production",paidAt:row.startedAt,status:"approved"})))continue;
      count("subscription_expiring",await enqueueNotification({type:"subscription_expiring",recipientUserId:owner,organizationId:row.organizationId,mode,delayMinutes:0,payload:{planName:row.planName,expiresAt:row.expiresAt.toISOString()},dedupeKey:`subscription_expiring:${row._id}:${row.expiresAt.toISOString()}`}));
    }
  }

  if (settings.invitation_expiring.enabled) {
    const horizon = new Date(now.getTime()+7*86_400_000);
    const rows=await EventDB.find({archivedAt:null,published:true,ticketingMode:{$ne:true},"billingGrant.kind":"package","billingGrant.status":"active","billingGrant.mode":"production","billingGrant.validUntil":{$gt:now,$lte:horizon}}).select("organizationId eventName billingGrant").sort({"billingGrant.validUntil":1}).limit(BATCH).lean();
    const owners=await ownersByOrganization(rows.flatMap(row=>row.organizationId?[row.organizationId]:[]));
    for(const row of rows){
      const owner=owners.get(String(row.organizationId)), expiry=row.billingGrant?.validUntil;
      if(!owner||!expiry||!row.organizationId)continue;
      const days=Math.ceil((expiry.getTime()-now.getTime())/86_400_000);
      if(![7,3,1].includes(days))continue;
      count("invitation_expiring",await enqueueNotification({type:"invitation_expiring",recipientUserId:owner,organizationId:row.organizationId,eventId:row._id,mode,delayMinutes:0,payload:{eventName:row.eventName,eventId:String(row._id),expiresAt:expiry.toISOString()},dedupeKey:`invitation_expiring:${row._id}:${expiry.toISOString()}:${days}`}));
    }
  }

  return counts;
}
