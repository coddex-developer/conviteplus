import { getAdminSettingsRecord, getSmtpSettings } from "@/lib/admin-settings";
import { isSmtpConfigured, sendNotificationEmail } from "@/lib/smtp";
import { resolvePublicAppUrl } from "@/lib/email-variables";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import UserDB from "@/models/UserDB";
import EventDB from "@/models/EventDB";

function escape(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export async function sendGiftReservationEmail(input: {
  eventId: string;
  guestName: string;
  giftName: string;
  action: "reserve" | "release";
}) {
  try {
    const smtp = await getSmtpSettings();
    if (!smtp.enabled || !isSmtpConfigured(smtp)) return;
    const [event, settings] = await Promise.all([
      EventDB.findById(input.eventId).select("organizationId eventName emailNotificationsEnabled").lean(),
      getAdminSettingsRecord(),
    ]);
    if (!event?.organizationId || event.emailNotificationsEnabled === false) return;
    const members = await OrganizationMemberDB.find({ organizationId: event.organizationId, active: true, role: "owner" }).select("userId").lean();
    const owners = await UserDB.find({ _id: { $in: members.map(member => member.userId) }, role: "organizer", active: true, emailVerifiedAt: { $type: "date" } }).select("login").lean();
    const appUrl = resolvePublicAppUrl(settings);
    const href = appUrl + "/organizador/eventos/" + input.eventId + "/presentes";
    const heading = input.action === "reserve" ? "Novo presente reservado" : "Reserva de presente liberada";
    const detail = input.action === "reserve"
      ? input.guestName + " reservou o presente " + input.giftName + "."
      : input.guestName + " liberou a reserva do presente " + input.giftName + ".";
    const lines = [detail, "Evento: " + event.eventName + ".", "Acompanhe a disponibilidade e as reservas na lista de presentes."];
    const results = await Promise.allSettled([...new Set(owners.map(owner => owner.login))].map(to => sendNotificationEmail(smtp, {
      to,
      subject: heading + " — ConvitePlus",
      text: [heading, ...lines, href].join("\n\n"),
      html: `<!doctype html><html lang="pt-BR"><body style="font-family:Arial,sans-serif;background:#f4f4f5;padding:24px"><div style="max-width:600px;margin:auto;background:white;border-radius:16px;padding:28px"><img src="${escape(appUrl)}/images/logo.png" alt="ConvitePlus" width="120" /><h1 style="color:#5b46e0;font-size:23px">${escape(heading)}</h1>${lines.map(line => `<p style="line-height:1.6">${escape(line)}</p>`).join("")}<p><a href="${escape(href)}">Ver lista de presentes</a></p></div></body></html>`,
    })));
    for (const result of results) {
      if (result.status === "rejected") console.error("Falha no e-mail de reserva de presente:", result.reason);
    }
  } catch (error) {
    console.error("Falha ao preparar e-mail de reserva de presente:", error);
  }
}
