import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

export const mercadoPagoMode = z.enum(["test", "production"]);
export type MercadoPagoMode = z.infer<typeof mercadoPagoMode>;

export async function mercadoPagoActiveMode(): Promise<MercadoPagoMode> {
  const { default: AdminSettingsDB } = await import("@/models/AdminSettingsDB");
  const settings = await AdminSettingsDB.findOne({ key: "primary" }).select("mercadoPagoTestMode").lean();
  return settings?.mercadoPagoTestMode === true ? "test" : "production";
}

export function matchesMercadoPagoEnvironment(mode: MercadoPagoMode, liveMode: boolean, testSeller: boolean) {
  return mode === "production" ? liveMode && !testSeller : !liveMode || testSeller;
}

function httpsOrigin(raw: string | undefined) {
  try {
    const url = new URL(raw ?? "");
    return url.protocol === "https:" && url.href === url.origin + "/" ? url.origin : null;
  } catch { return null; }
}

export function mercadoPagoCheckoutOrigin() {
  const explicit = process.env.MERCADO_PAGO_CHECKOUT_ORIGIN?.trim();
  if (explicit) return httpsOrigin(explicit);

  const vercelHost = process.env.VERCEL_ENV === "production" ? process.env.VERCEL_PROJECT_PRODUCTION_URL : undefined;
  return httpsOrigin(process.env.PUBLIC_APP_URL) ?? httpsOrigin(vercelHost && `https://${vercelHost}`);
}

export function mercadoPagoCheckoutUrl(raw: string) {
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && !url.username && !url.password &&
      ["www.mercadopago.com.br", "www.mercadopago.com", "www.mercadopago.com.ar",
        "sandbox.mercadopago.com.br", "sandbox.mercadopago.com", "sandbox.mercadopago.com.ar"].includes(url.hostname)
      ? url.href : null;
  } catch { return null; }
}

export function validMercadoPagoSignature(secret: string, id: string, requestId: string, signature: string, now = Date.now()) {
  if (!secret || signature.length > 1024 || !Number.isFinite(now)) return false;
  if (!/^[a-zA-Z0-9_-]{1,100}$/.test(id) || !/^[a-zA-Z0-9_-]{1,150}$/.test(requestId)) return false;
  const pieces = signature.split(",").map((part) => part.trim().split("="));
  const timestamps = pieces.filter(([key]) => key === "ts");
  const hashes = pieces.filter(([key]) => key === "v1");
  if (timestamps.length !== 1 || hashes.length !== 1) return false;
  const timestamp = timestamps[0][1];
  const hash = hashes[0][1];
  if (!/^(?:\d{10}|\d{13})$/.test(timestamp ?? "") || !/^[a-f0-9]{64}$/i.test(hash ?? "") || pieces.some(part => part.length !== 2)) return false;
  // Accept seconds or milliseconds. Provider retries may retain the original timestamp.
  // Future clock skew is bounded; durable delivery receipts and financial reconciliation
  // handle old/replayed signatures without discarding legitimate delayed notifications.
  const signedAt = Number(timestamp) * (timestamp.length === 10 ? 1000 : 1);
  if (signedAt - now > 10 * 60 * 1000) return false;
  const message = `id:${id.toLowerCase()};request-id:${requestId};ts:${timestamp};`;
  return timingSafeEqual(createHmac("sha256", secret).update(message).digest(), Buffer.from(hash, "hex"));
}

export async function mercadoPagoRequest(path: string, token: string, init?: RequestInit, idempotencyKey?: string) {
  const url = new URL(path, "https://api.mercadopago.com");
  if (url.origin !== "https://api.mercadopago.com") throw new Error("Destino inválido do Mercado Pago.");
  return fetch(url, {
    ...init,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(12000),
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json",
      ...(idempotencyKey ? { "X-Idempotency-Key": idempotencyKey } : {}),
    },
  });
}
