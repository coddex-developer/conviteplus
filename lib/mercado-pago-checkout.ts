import { decryptAdminSecret } from "@/lib/admin-settings";
import { mercadoPagoCheckoutOrigin, type MercadoPagoMode } from "@/lib/mercado-pago";
import MercadoPagoSettingsDB from "@/models/MercadoPagoSettingsDB";

export const checkoutUnavailableMessage = "A contratação online está indisponível no momento.";

export async function getMercadoPagoCheckout(mode: MercadoPagoMode) {
  const origin = mercadoPagoCheckoutOrigin();
  const settings = await MercadoPagoSettingsDB.findOne({ mode }).select("collectorId testSeller +tokenEncrypted").lean();
  let token: string | null = null;
  try {
    token = decryptAdminSecret(settings?.tokenEncrypted);
  } catch {
    console.error("Não foi possível ler o Access Token salvo para o checkout do Mercado Pago.");
  }

  const sandbox = mode === "test" && (!settings?.testSeller || Boolean(token?.startsWith("TEST-")));
  const connection = origin && settings && token
    ? { origin, token, collectorId: settings.collectorId, sandbox }
    : null;
  return {
    connection,
    availability: {
      monthly: Boolean(connection && !sandbox),
      package: Boolean(connection),
    },
  };
}
