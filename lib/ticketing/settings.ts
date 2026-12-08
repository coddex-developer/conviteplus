import { cache } from "react";
import { connection } from "next/server";
import dbConnect from "@/lib/mongodb";
import { decryptAdminSecret, encryptAdminSecret } from "@/lib/admin-settings";
import TicketingSettingsDB from "@/models/TicketingSettingsDB";
import { ticketFlags, ticketPublicFields, ticketSecretFields, type TicketSettingKey } from "@/lib/ticketing/settings-fields";

export const ticketEnvironment = () => process.env.VERCEL_ENV || process.env.NODE_ENV || "development";
export const ticketIsolation = () => ticketEnvironment() !== "production" && process.env.TICKETING_ISOLATED_TEST_DATABASE === "true";
export const ticketEncryptionReady = () => Buffer.byteLength(process.env.SETTINGS_ENCRYPTION_KEY ?? "") >= 32;

type SettingsRecord = { values?: Record<string,string> | Map<string,string>; secrets?: Record<string,string> | Map<string,string> };
function valueOf(record: Record<string,string> | Map<string,string> | undefined, key:string) {
  return record instanceof Map ? record.get(key) : record?.[key];
}
const loadSettings = cache(async () => {
  // Administrative settings are live request data, never build-time data.
  await connection();
  await dbConnect();
  return await TicketingSettingsDB.findOne({key:ticketEnvironment()}).select("+secrets").lean<SettingsRecord | null>();
});
export async function ticketValue(key:TicketSettingKey):Promise<string|undefined> {
  const row = await loadSettings();
  if ((ticketSecretFields as readonly string[]).includes(key)) {
    const encrypted = valueOf(row?.secrets,key);
    return encrypted ? decryptAdminSecret(encrypted) ?? undefined : process.env[key];
  }
  return valueOf(row?.values,key) ?? process.env[key] ?? (key === "TICKETING_SALES_PAUSED" ? "true" : undefined);
}
export async function ticketSettingsForAdmin() {
  const row = await loadSettings();
  const flags = Object.fromEntries(ticketFlags.map(([key]) => [key,(valueOf(row?.values,key) ?? process.env[key] ?? (key === "TICKETING_SALES_PAUSED" ? "true":"false")) === "true"]));
  const fields = Object.fromEntries(ticketPublicFields.map(key=>[key,valueOf(row?.values,key) ?? process.env[key] ?? ""]));
  const secrets = Object.fromEntries(ticketSecretFields.map(key=>[key,Boolean(valueOf(row?.secrets,key) || process.env[key])]));
  return {flags,fields,secrets,environment:ticketEnvironment(),isolated:ticketIsolation(),encryptionReady:ticketEncryptionReady(),cronConfigured:Buffer.byteLength(process.env.TICKETING_CRON_SECRET??"")>=32};
}
export async function saveTicketSettings(values:Partial<Record<TicketSettingKey,string>>,actorId:string) {
  await dbConnect();
  const updates:Record<string,string> = {};
  for (const [key,value] of Object.entries(values)) {
    if ((ticketSecretFields as readonly string[]).includes(key)) {
      if (!ticketEncryptionReady()) throw new Error("Chave de criptografia indisponível");
      if (value) updates["secrets."+key] = encryptAdminSecret(value);
    } else updates["values."+key]=value;
  }
  if (!Object.keys(updates).length) return;
  const { withDbTransaction } = await import("@/lib/db-transaction");
  const { recordAudit } = await import("@/lib/audit");
  await withDbTransaction(async session=>{
    const saved=await TicketingSettingsDB.findOneAndUpdate({key:ticketEnvironment()},{$set:updates},{upsert:true,new:true,runValidators:true,session});
    if (!saved) throw new Error("Configuração indisponível");
    await recordAudit({actorId,role:"admin",resourceId:saved._id,action:"ticketing.settings_updated"},session);
  });
}
