import { getSmtpSettings } from "@/lib/admin-settings";
import { isSmtpConfigured } from "@/lib/smtp";
import { resolveBrandOrigin } from "@/lib/email-brand";
import type { NotificationPrincipal } from "./auth";
import { resolveDeliveryRecipient } from "./delivery-principal";
import { getNotificationPreferences } from "./preferences";
import type { NotificationPreferencesResponse } from "./preferences-types";
import { getPushStatus } from "./push";

export async function emailDeliveryAvailable(principal: NotificationPrincipal) {
  try {
    const [smtp, recipient, origin] = await Promise.all([getSmtpSettings(), resolveDeliveryRecipient(principal), resolveBrandOrigin()]);
    return Boolean(smtp.enabled && isSmtpConfigured(smtp) && recipient?.email && origin?.startsWith("https://"));
  } catch { return false; }
}

export async function getNotificationPreferencesResponse(principal: NotificationPrincipal): Promise<NotificationPreferencesResponse> {
  const [preferences, push, available] = await Promise.all([getNotificationPreferences(principal), getPushStatus(principal), emailDeliveryAvailable(principal)]);
  return { preferences, delivery: { push, email: { available } } };
}
