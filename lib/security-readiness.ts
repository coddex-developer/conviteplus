import dbConnect from "@/lib/mongodb";
import AdminMfaDB from "@/models/AdminMfaDB";
import AuditLogDB from "@/models/AuditLogDB";
import PrivacyAssetDeletionDB from "@/models/PrivacyAssetDeletionDB";
export function securityConfigurationChecks(env: NodeJS.ProcessEnv = process.env) {
  const independentKey = Boolean(env.SETTINGS_ENCRYPTION_KEY && Buffer.byteLength(env.SETTINGS_ENCRYPTION_KEY) >= 32 && env.SETTINGS_ENCRYPTION_KEY !== env.JWT_SECRET);
  return [
    { name: "Credenciais administrativas", ready: Boolean(env.ADMIN_USERNAME && env.ADMIN_PASSWORD), detail: "A configuração é conferida sem exibir os valores." },
    { name: "Criptografia independente", ready: independentKey, detail: "A chave de configurações precisa ter pelo menos 32 bytes e ser diferente da chave de sessões." },
    { name: "Política de conteúdo aplicada", ready: env.NODE_ENV === "production" && env.SECURITY_CSP_REPORT_ONLY !== "true", detail: "A política compatível bloqueia origens não autorizadas; a candidata mais restrita permanece em observação." },
    { name: "Autenticação dos workers", ready: Boolean(env.CRON_SECRET && env.CRON_SECRET.length >= 16), detail: "Workers rejeitam chamadas sem a credencial própria." },
  ];
}
export async function getSecurityReadiness() {
  await dbConnect();
  const since = new Date(Date.now() - 15 * 60_000);
  const [mfa, loginEvents, suspiciousGates, cleanupQueue] = await Promise.all([
    AdminMfaDB.countDocuments({}),
    AuditLogDB.find({ role: "admin", action: { $in: ["session.login", "admin.mfa.enroll", "admin.mfa.recovery"] } }).select("action createdAt").sort({ createdAt: -1, _id: -1 }).limit(10).lean<{ action: string; createdAt: Date }[]>(),
    AuditLogDB.aggregate<{ count: number }>([
      { $match: { action: "ticket.gate.denied", createdAt: { $gte: since } } },
      { $group: { _id: { event: "$resourceId", actor: "$actorId" }, count: { $sum: 1 } } },
      { $match: { count: { $gte: 10 } } }, { $limit: 100 },
    ]),
    PrivacyAssetDeletionDB.countDocuments({ state: { $ne: "done" } }),
  ]);
  return { checks: securityConfigurationChecks(), mfaEnrolled: mfa > 0, loginEvents, suspiciousGateCount: suspiciousGates.length, cleanupQueue };
}
