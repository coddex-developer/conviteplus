import type { ClientSession } from "mongoose";
import { enqueueNotification } from "@/lib/notifications/outbox";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";

/** Gatilhos de negócio: apenas registram no outbox (idempotente); nunca enviam SMTP nem lançam erro ao chamador. */
async function safely(work: () => Promise<unknown>) {
  try {
    await work();
  } catch (error) {
    console.error("Não foi possível registrar a notificação:", error instanceof Error ? error.message : "erro");
  }
}

export async function organizationOwner(organizationId: unknown, session?: ClientSession) {
  const query = OrganizationMemberDB.findOne({ organizationId, role: "owner", active: true }).select("userId");
  const row = await (session ? query.session(session) : query).lean();
  return row?.userId ?? null;
}

export function notifyOrganizationOwner(
  type: string,
  organizationId: unknown,
  extra: { dedupeKey: string; eventId?: unknown; orderId?: unknown; payload?: Record<string, unknown>; providerPaymentId?: string; mode?: "test" | "production" },
  session?: ClientSession,
) {
  return safely(async () => {
    const owner = await organizationOwner(organizationId, session);
    if (!owner) return;
    await enqueueNotification({ type, recipientUserId: owner, organizationId, delayMinutes: 0, ...extra }, session);
  });
}

export function notifyUser(
  type: string,
  recipientUserId: unknown,
  extra: { dedupeKey: string; organizationId?: unknown; eventId?: unknown; orderId?: unknown; payload?: Record<string, unknown>; providerPaymentId?: string; mode?: "test" | "production" },
  session?: ClientSession,
) {
  return safely(() => enqueueNotification({ type, recipientUserId, delayMinutes: 0, ...extra }, session));
}
