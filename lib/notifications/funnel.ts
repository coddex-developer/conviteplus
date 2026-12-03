import dbConnect from "@/lib/mongodb";
import { mercadoPagoActiveMode } from "@/lib/mercado-pago";
import { enqueueNotification, getNotificationSettings } from "@/lib/notifications/outbox";
import CheckoutOrderDB from "@/models/CheckoutOrderDB";
import EventDB from "@/models/EventDB";
import EventPublicationDB from "@/models/EventPublicationDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import UserDB from "@/models/UserDB";

const BATCH = 200;
const minutes = (value: number) => value * 60_000;

async function ownersByOrganization(organizationIds: unknown[]) {
  const rows = await OrganizationMemberDB.find({ organizationId: { $in: organizationIds }, role: "owner", active: true })
    .select("organizationId userId").lean();
  return new Map(rows.map((row) => [String(row.organizationId), row.userId]));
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
  const mode = await mercadoPagoActiveMode();
  const settings = await getNotificationSettings();
  const counts: Record<string, number> = {};
  const count = (type: string, created: boolean) => { if (created) counts[type] = (counts[type] ?? 0) + 1; };

  if (settings.signup_no_invite.enabled) {
    const users = await UserDB.find({
      role: "organizer", active: true,
      createdAt: { $lte: new Date(now.getTime() - minutes(settings.signup_no_invite.delayMinutes)), $gte: new Date(now.getTime() - 14 * 86_400_000) },
    }).select("_id").limit(BATCH).lean();
    for (const user of users) {
      const memberships = await OrganizationMemberDB.find({ userId: user._id, active: true }).select("organizationId").lean();
      if (await EventDB.exists({ organizationId: { $in: memberships.map((row) => row.organizationId) } })) continue;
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
    }).select("organizationId eventName dateOfEvent timeOfEvent addressOfEvent city state updatedAt").limit(BATCH).lean();
    const owners = await ownersByOrganization(drafts.map((event) => event.organizationId));
    for (const event of drafts) {
      const owner = owners.get(String(event.organizationId));
      if (!owner) continue;
      const type = isComplete(event as unknown as Record<string, unknown>) ? "ready_not_published" : "draft_abandoned";
      if (now.getTime() - event.updatedAt.getTime() < minutes(settings[type].delayMinutes)) continue;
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

  if (settings.publication_expiring.enabled) {
    const horizon = new Date(now.getTime() + minutes(settings.publication_expiring.delayMinutes));
    const rights = await EventPublicationDB.find({ mode, status: "active", kind: "package", validUntil: { $gt: now, $lte: horizon } })
      .select("eventId organizationId validUntil").limit(BATCH).lean();
    const owners = await ownersByOrganization(rights.map((right) => right.organizationId));
    for (const right of rights) {
      const owner = owners.get(String(right.organizationId));
      const event = owner && right.validUntil
        ? await EventDB.findOne({ _id: right.eventId, organizationId: right.organizationId, archivedAt: null, published: true }).select("eventName").lean()
        : null;
      if (!owner || !event || !right.validUntil) continue;
      count("publication_expiring", await enqueueNotification({
        type: "publication_expiring", recipientUserId: owner, organizationId: right.organizationId, eventId: right.eventId, mode, delayMinutes: 0,
        payload: { eventName: event.eventName, eventId: String(right.eventId), validUntil: right.validUntil.toISOString() },
        dedupeKey: `publication_expiring:${right.eventId}:${right.validUntil.toISOString().slice(0, 10)}`,
      }));
    }
  }

  return counts;
}
