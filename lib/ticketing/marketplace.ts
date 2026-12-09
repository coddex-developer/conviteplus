import { ticketValue } from "@/lib/ticketing/settings";
import { createHash, randomBytes } from "node:crypto";
import { encryptAdminSecret, decryptAdminSecret } from "@/lib/admin-settings";
import { MercadoPagoConfig, Preference } from "mercadopago";
import {ticketMarketplaceMode,matchesTicketLiveMode,ticketCheckoutUrl,type TicketMarketplaceMode} from "./marketplace-mode";
import TicketSellerDB from "@/models/TicketSellerDB";
import TicketSellerOAuthDB from "@/models/TicketSellerOAuthDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import OrganizationDB from "@/models/OrganizationDB";
import UserDB from "@/models/UserDB";
import { withDbTransaction } from "@/lib/db-transaction";
import { financialProofMatches } from "@/lib/financial-mfa-policy";
import type { OrganizerFinancialMfaProof } from "@/lib/organizer-financial-mfa";
import type { Types } from "mongoose";
export type Scope = { userId: Types.ObjectId; organizationId: Types.ObjectId };
const digest = (value: string) => createHash("sha256").update(value).digest("base64url");
export async function marketplaceSettings() {
  const mode=ticketMarketplaceMode();
  if(!mode||(await ticketValue("TICKETING_EXPERIMENTAL"))!=="true")return null;
  if(mode==="test"&&(await ticketValue("TICKETING_MARKETPLACE_TEST_ENABLED"))!=="true")return null;
  // Real checkout is opt-in and requires an explicitly reviewed deployment and a worker secret.
  if(mode==="production"&&(process.env.TICKETING_LIVE_READY!=="true"||(await ticketValue("TICKETING_MARKETPLACE_PRODUCTION_ENABLED"))!=="true"||Buffer.byteLength(process.env.TICKETING_CRON_SECRET??"")<32))return null;
  // Seller credentials must not depend on the authentication JWT signing secret.
  if (!process.env.SETTINGS_ENCRYPTION_KEY || Buffer.byteLength(process.env.SETTINGS_ENCRYPTION_KEY) < 32) return null;
  const clientId = (await ticketValue("TICKETING_MP_CLIENT_ID"))?.trim();
  const clientSecret = (await ticketValue("TICKETING_MP_CLIENT_SECRET"))?.trim();
  const webhookSecret = (await ticketValue("TICKETING_MP_WEBHOOK_SECRET"))?.trim();
  const commission = (await ticketValue("TICKETING_MP_FEE_BPS"))?.trim();
  let origin: string;
  try { const url = new URL((await ticketValue("TICKETING_MP_ORIGIN")) ?? ""); if (url.protocol !== "https:" || url.href !== url.origin + "/") return null; origin = url.origin; } catch { return null; }
  if (!clientId || !clientSecret || !webhookSecret || !commission || !/^\d{1,5}$/.test(commission) || Number(commission) > 10000) return null;
  return { mode,clientId, clientSecret, webhookSecret, feeBps: Number(commission), origin, redirectUri: origin + "/api/organizador/ticket-marketplace/callback" };
}
export async function isSellerOwner(scope: Scope) {
  return Boolean(await OrganizationMemberDB.exists({ organizationId: scope.organizationId, userId: scope.userId, role: "owner", active: true }));
}
export async function beginSellerOAuth(scope: Scope, proof: OrganizerFinancialMfaProof) {
  const settings = (await marketplaceSettings());
  if (!settings || !financialProofMatches(proof, scope) || !await isSellerOwner(scope)) return null;
  const { allowFinancialAction } = await import("./financial-rate");
  if (!await allowFinancialAction("seller-oauth", String(scope.userId), 3)) return null;
  const state = randomBytes(32).toString("base64url"), verifier = randomBytes(48).toString("base64url");
  await TicketSellerOAuthDB.init();
  const saved = await withDbTransaction(async session => {
    const user = await UserDB.updateOne({ _id: scope.userId, role: "organizer", active: true }, { $inc: { privacyGuard: 1 } }, { session });
    const organization = await OrganizationDB.updateOne({ _id: scope.organizationId, active: true }, { $inc: { eventQuotaGuard: 1 } }, { session });
    if (user.matchedCount !== 1 || organization.matchedCount !== 1 || !await OrganizationMemberDB.exists({ ...scope, userId: scope.userId, role: "owner", active: true }).session(session)) return false;
    await new TicketSellerOAuthDB({ stateHash: digest(state), ...scope, sessionId: proof.sessionId, financialMfaVersion: proof.factorVersion, mode:settings.mode, verifierEncrypted: encryptAdminSecret(verifier), expiresAt: new Date(Date.now() + 10 * 60_000) }).save({ session });
    return true;
  });
  if (!saved) return null;
  const url = new URL("https://auth.mercadopago.com/authorization");
  url.search = new URLSearchParams({ client_id: settings.clientId, response_type: "code", platform_id: "mp", state, redirect_uri: settings.redirectUri, code_challenge: digest(verifier), code_challenge_method: "S256" }).toString();
  return url.href;
}
export async function completeSellerOAuth(scope: Scope, code: string, state: string, proof: OrganizerFinancialMfaProof) {
  const settings = (await marketplaceSettings());
  if (!settings || !financialProofMatches(proof, scope) || !await isSellerOwner(scope) || !/^[A-Za-z0-9_-]{43}$/.test(state) || !code || code.length > 512) return false;
  const pending = await TicketSellerOAuthDB.findOneAndDelete({ stateHash: digest(state), ...scope, sessionId: proof.sessionId, financialMfaVersion: proof.factorVersion, mode:settings.mode, expiresAt: { $gt: new Date() } }).select("+verifierEncrypted");
  if (!pending) return false;
  const verifier = decryptAdminSecret(pending.verifierEncrypted);
  if (!verifier) return false;
  const response = await fetch("https://api.mercadopago.com/oauth/token", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ client_id: settings.clientId, client_secret: settings.clientSecret, grant_type: "authorization_code", code, redirect_uri: settings.redirectUri, code_verifier: verifier, test_token: settings.mode === "test" }), cache: "no-store", redirect: "error", signal: AbortSignal.timeout(12000) });
  if (!response.ok) return false;
  const token = await response.json();
  if (!matchesTicketLiveMode(settings.mode,token.live_mode) || typeof token.access_token !== "string" || typeof token.refresh_token !== "string" || !Number.isSafeInteger(token.expires_in) || token.expires_in <= 0 || token.expires_in > 366 * 86400 || !/^\d{1,30}$/.test(String(token.user_id))) return false;
  const collectorId = String(token.user_id);
  // Never replace a seller identity associated with an existing organization.
  await TicketSellerDB.init();
  try {
    return await withDbTransaction(async session => {
      if (!financialProofMatches(proof, scope)) return false;
      const user = await UserDB.updateOne({ _id: scope.userId, role: "organizer", active: true }, { $inc: { privacyGuard: 1 } }, { session });
      const organization = await OrganizationDB.updateOne({ _id: scope.organizationId, active: true }, { $inc: { eventQuotaGuard: 1 } }, { session });
      if (user.matchedCount !== 1 || organization.matchedCount !== 1 || !await OrganizationMemberDB.exists({ ...scope, userId: scope.userId, role: "owner", active: true }).session(session)) return false;
      const row = await TicketSellerDB.findOneAndUpdate({ organizationId: scope.organizationId, mode: settings.mode, collectorId, $or: [{ refreshLock: null }, { refreshStartedAt: { $lt: new Date(Date.now() - 120000) } }] }, { $set: { tokenEncrypted: encryptAdminSecret(token.access_token), refreshEncrypted: encryptAdminSecret(token.refresh_token), refreshLock: null, refreshStartedAt: null, refreshNeedsReconnect: false, expiresAt: new Date(Date.now() + token.expires_in * 1000) } }, { upsert: true, new: true, runValidators: true, session });
      return Boolean(row);
    });
  } catch { return false; }
}
export async function sellerCredentials(organizationId: Types.ObjectId | string,expectedMode?:TicketMarketplaceMode) {
  const settings = (await marketplaceSettings());
  if (!settings || (expectedMode&&settings.mode!==expectedMode)) return null;
  const row = await TicketSellerDB.findOne({ organizationId, mode: settings.mode }).select("+tokenEncrypted +refreshEncrypted +refreshLock");
  if (!row) return null;
  // An unexpired credential may be used while renewal is not yet needed.
  if (row.refreshNeedsReconnect || row.refreshLock) return null;
  if (row.expiresAt > new Date(Date.now() + 5 * 60_000)) {
    const accessToken = decryptAdminSecret(row.tokenEncrypted);
    return accessToken ? { collectorId: String(row.collectorId), accessToken } : null;
  }
  const lock = randomBytes(24).toString("hex");
  const locked = await TicketSellerDB.findOneAndUpdate({ _id: row._id, mode: settings.mode, collectorId: row.collectorId, refreshLock: null, refreshNeedsReconnect: { $ne: true }, expiresAt: row.expiresAt }, { $set: { refreshLock: lock, refreshStartedAt: new Date() } }, { new: true }).select("+refreshEncrypted");
  if (!locked) return null;
  try {
    const refresh = decryptAdminSecret(locked.refreshEncrypted);
    if (!refresh) throw new Error("Missing refresh token");
    const response = await fetch("https://api.mercadopago.com/oauth/token", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ client_id: settings.clientId, client_secret: settings.clientSecret, grant_type: "refresh_token", refresh_token: refresh, test_token: settings.mode === "test" }), cache: "no-store", redirect: "error", signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error("Refresh rejected");
    const token = await response.json();
    if (!matchesTicketLiveMode(settings.mode,token.live_mode) || String(token.user_id) !== String(locked.collectorId) || typeof token.access_token !== "string" || !token.access_token || typeof token.refresh_token !== "string" || !token.refresh_token || !Number.isSafeInteger(token.expires_in) || token.expires_in <= 300 || token.expires_in > 366 * 86400) throw new Error("Invalid refresh");
    const updated = await TicketSellerDB.updateOne({ _id: locked._id, refreshLock: lock }, { $set: { tokenEncrypted: encryptAdminSecret(token.access_token), refreshEncrypted: encryptAdminSecret(token.refresh_token), expiresAt: new Date(Date.now() + token.expires_in * 1000), refreshedAt: new Date(), refreshNeedsReconnect: false, refreshLock: null, refreshStartedAt: null } }, { runValidators: true });
    return updated.modifiedCount === 1 ? { collectorId: String(locked.collectorId), accessToken: token.access_token } : null;
  } catch {
    // A timeout can have rotated the remote credential. Do not blindly retry it.
    await TicketSellerDB.updateOne({ _id: locked._id, refreshLock: lock }, { $set: { refreshNeedsReconnect: true, refreshLock: null, refreshStartedAt: null } });
    return null;
  }
}
export function splitFeeCents(priceCents: number, bps: number) {
  if (!Number.isSafeInteger(priceCents) || priceCents <= 0 || priceCents > 99999999 || !Number.isSafeInteger(bps) || bps < 0 || bps > 10000) throw new Error("Invalid fee");
  return Math.floor(priceCents * bps / 10000);
}
export async function createTestPreference(order: { id: string; name: string; grossCents: number; feeCents: number; expiresAt: Date; quantity?:number;unitPriceCents?:number;items?:{id:string;name:string;quantity:number;unitPriceCents:number}[] }, accessToken: string) {
  const settings = (await marketplaceSettings());
  if (!settings || order.expiresAt <= new Date()) throw new Error("Marketplace unavailable");
  const callback = settings.origin + "/api/ticket-marketplace/webhook/" + encodeURIComponent(order.id);
  const returnUrl = settings.origin + "/convidado/ingressos";
  const preference = new Preference(new MercadoPagoConfig({accessToken,options:{timeout:12000,maxRetries:0}}));
  const items=order.items??[{id:order.id,name:order.name,quantity:order.quantity??1,unitPriceCents:order.unitPriceCents??order.grossCents}];
  if(items.reduce((sum,item)=>sum+item.quantity*item.unitPriceCents,0)!==order.grossCents)throw Error("Preference total mismatch");
  const data=await preference.create({body:{
    items:items.map(item=>({id:item.id,title:item.name.slice(0,120),quantity:item.quantity,currency_id:"BRL",unit_price:item.unitPriceCents/100})),
    marketplace_fee: order.feeCents / 100, external_reference: order.id, notification_url: callback,
    expires: true, expiration_date_from: new Date().toISOString(), expiration_date_to: order.expiresAt.toISOString(), date_of_expiration: order.expiresAt.toISOString(),
    back_urls: { success: returnUrl, pending: returnUrl, failure: returnUrl }, auto_return: "approved",
  },requestOptions:{idempotencyKey:order.id}});
  const url=ticketCheckoutUrl(settings.mode==="test"?data.sandbox_init_point:data.init_point,settings.mode);
  if(!url||typeof data.id!=="string"||!data.id)throw new Error("Invalid checkout preference");
  return { preferenceId: data.id, checkoutUrl: url };
}
