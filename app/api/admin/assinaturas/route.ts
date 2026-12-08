import { withApiContract } from "@/shared/http/contract";

import { createHash } from "node:crypto";
import AuditLogDB from "@/models/AuditLogDB";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession , getFreshAdminSession } from "@/lib/admin-auth";
import { recordAudit } from "@/lib/audit";
import { lockOrganizationBilling } from "@/lib/billing";
import { withDbTransaction } from "@/lib/db-transaction";
import PlanDB from "@/models/PlanDB";
import SubscriptionDB from "@/models/SubscriptionDB";

const id = z.string().regex(/^[a-f0-9]{24}$/i).toLowerCase();
const nonce = z.uuid().toLowerCase();
const reason = z.string().trim().min(3).max(300);
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("grant"), organizationId: id, planId: id, reason: z.string().trim().max(300).optional(), nonce }).strict(),
  z.object({ action: z.literal("revoke"), organizationId: id, reason, nonce }).strict(),
]);

async function handlePOST(request: NextRequest) {
  try {
    const actor = await getAdminSession(request);
    if (!actor) return NextResponse.json({ message: "Acesso não autorizado." }, { status: 401 });
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ message: "Informe a organização, o plano e o motivo da alteração." }, { status: 400 });
    const data = parsed.data;
    const now = new Date();
    const operationKey = createHash("sha256").update(`subscription:${actor.id}:${data.organizationId}:${data.nonce}`).digest("hex");
    const operationFingerprint = createHash("sha256").update(JSON.stringify({
      action: data.action, organizationId: data.organizationId,
      planId: data.action === "grant" ? data.planId : null, reason: data.reason ?? "",
    })).digest("hex");
    const saved = await withDbTransaction(async (session) => {
      if (!(await lockOrganizationBilling(data.organizationId, session))) return false;
      // This organization write serializes concurrent operations before the
      // idempotency lookup. The audit key and fingerprint commit with the benefit.
      const previous = await AuditLogDB.findOne({ operationKey }).select("operationFingerprint").session(session).lean();
      if (previous) return previous.operationFingerprint === operationFingerprint ? true : "replayed_input" as const;
      const current = await SubscriptionDB.findOne({ organizationId: data.organizationId }).session(session);
      // Provider-managed subscriptions must be changed through their provider workflow.
      if (current?.providerSubscriptionId) return "provider" as const;
      if (data.action === "revoke") {
        if (!current || current.revokedAt) return false;
        current.revokedAt = now;
        current.status = "cancelled";
        current.providerSubscriptionState = "cancelled";
        current.suspendedReason = "admin_revocation";
        await current.save({ session });
        await recordAudit({ operationKey, operationFingerprint, actorId: actor.id, role: "admin", organizationId: data.organizationId, resourceId: current._id, action: "subscription.revoke", reason: data.reason }, session);
        return true;
      }
      const plan = await PlanDB.findOne({ _id: data.planId, available: true, purchaseKind: "monthly", deletedAt: null }).session(session).lean();
      if (!plan) return false;
      const extend = current && !current.revokedAt && current.expiresAt > now && current.planId.equals(plan._id);
      const expiresAt = new Date((extend ? current.expiresAt.getTime() : now.getTime()) + plan.periodDays * 86400000);
      const row = await SubscriptionDB.findOneAndUpdate({ organizationId: data.organizationId }, { $set: {
        planId: plan._id, planName: plan.name, priceCents: plan.priceCents, maxActiveEvents: plan.maxActiveEvents,
        peoplePerEvent: plan.peoplePerEvent ?? 100000,
        startedAt: extend ? current.startedAt : now, expiresAt, revokedAt: null,
        status: "active",
        providerSubscriptionId: null,
        providerSubscriptionState: "manual",
        cancellationScheduledAt: null,
        pastDueAt: null,
        suspendedReason: null,
        pendingPlanId: null,
        pendingPlanName: null,
        pendingPriceCents: null,
        pendingMaxActiveEvents: null,
        pendingPeoplePerEvent: null,
        pendingChangeEffectiveAt: null,
      } }, { upsert: true, new: true, session, runValidators: true });
      await recordAudit({ operationKey, operationFingerprint, actorId: actor.id, role: "admin", organizationId: data.organizationId, resourceId: row._id, action: extend ? "subscription.renew" : "subscription.grant", reason: data.reason || "Concessão administrativa sem cobrança" }, session);
      return true;
    });
    if (saved === "replayed_input") return NextResponse.json({ code: "IDEMPOTENCY_CONFLICT", message: "Esta operação já foi usada com outros dados. Atualize a página antes de iniciar uma nova alteração." }, { status: 409 });
    if (saved === "provider") return NextResponse.json({ message: "Esta assinatura é gerenciada pelo Mercado Pago. Utilize o fluxo de gerenciamento do provedor para não manter cobranças indevidas." }, { status: 409 });
    return saved ? NextResponse.json({ saved }) : NextResponse.json({ message: "Organização, assinatura ativa ou plano disponível não encontrado." }, { status: 404 });
  } catch {
    return NextResponse.json({ message: "Não foi possível atualizar a assinatura." }, { status: 500 });
  }
}

export const POST = withApiContract({
  method: "POST", route: "/api/admin/assinaturas", kind: "private",
  async authorize(request) { const actor = await getFreshAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "json", maxBytes: 8192 }, origin: "same-origin",
  rate: { limit: 20, seconds: 60 },
}, handlePOST);
