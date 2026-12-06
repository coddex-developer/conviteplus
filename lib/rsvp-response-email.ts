import { getAdminSettingsRecord, getSmtpSettings } from "@/lib/admin-settings";
import { isSmtpConfigured, sendNotificationEmail } from "@/lib/smtp";
import { resolvePublicAppUrl } from "@/lib/email-variables";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import UserDB from "@/models/UserDB";
import GuestAccountDB from "@/models/GuestAccountDB";
import EventDB from "@/models/EventDB";
import { formatDateTimeInTimeZone } from "@/lib/timezone";

const messages = {
  confirmed: { label: "Vai participar", subject: "Presença confirmada", body: "Que alegria! Sua presença foi confirmada. Esperamos você nesse momento especial." },
  maybe: { label: "Talvez participe", subject: "Resposta registrada: talvez", body: "Sua resposta foi registrada. Se seus planos permitirem, atualize sua presença dentro das regras e do prazo do evento." },
  declined: { label: "Não vai participar", subject: "Resposta registrada: não vai", body: "Que pena que você não poderá participar! Agradecemos por avisar e esperamos ter você conosco em outra ocasião." },
} as const;

function escape(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export async function sendRsvpResponseEmails(input: {
  eventId: string; accountId: string; name: string; status: keyof typeof messages;
  companionCount: number; childCompanionCount: number; updated: boolean;
}) {
  try {
    const smtp = await getSmtpSettings();
    if (!smtp.enabled || !isSmtpConfigured(smtp)) return;
    const [event, account, settings] = await Promise.all([
      EventDB.findById(input.eventId).select("organizationId eventName dateOfEvent timeOfEvent addressOfEvent city state rsvpDeadline emailNotificationsEnabled").lean(),
      GuestAccountDB.findById(input.accountId).select("email emailVerified emailNotificationsEnabled").lean(),
      getAdminSettingsRecord(),
    ]);
    if (!event) return;
    const appUrl = resolvePublicAppUrl(settings);
    const message = messages[input.status];
    const detail = input.status === "confirmed"
      ? `Acompanhantes: ${input.companionCount - input.childCompanionCount} adulto(s) e ${input.childCompanionCount} criança(s). Total com o convidado: ${1 + input.companionCount}.`
      : "";
    const eventDetails = [
      event.dateOfEvent ? "Data: " + event.dateOfEvent.split("-").reverse().join("/") : "",
      event.timeOfEvent ? "Horário: " + event.timeOfEvent : "",
      event.addressOfEvent ? "Local: " + [event.addressOfEvent, event.city, event.state].filter(Boolean).join(" — ") : "",
      event.rsvpDeadline && input.status === "maybe" ? "Prazo para responder: " + formatDateTimeInTimeZone(event.rsvpDeadline) : "",
    ];
    const render = (heading: string, lines: string[], href: string) => ({
      text: [heading, ...lines, href].filter(Boolean).join("\n\n"),
      html: `<!doctype html><html lang="pt-BR"><body style="font-family:Arial,sans-serif;background:#f4f4f5;padding:24px"><div style="max-width:600px;margin:auto;background:white;border-radius:16px;padding:28px"><img src="${escape(appUrl)}/images/logo.png" alt="ConvitePlus" width="120" /><h1 style="color:#5b46e0;font-size:23px">${escape(heading)}</h1>${lines.filter(Boolean).map(line => `<p style="line-height:1.6">${escape(line)}</p>`).join("")}<p style="margin:24px 0"><a style="display:inline-block;background:#5b46e0;color:white;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:bold" href="${escape(href)}">Acessar minha área</a></p></div></body></html>`,
    });
    const jobs: Promise<unknown>[] = [];
    if (account?.email && account.emailVerified && account.emailNotificationsEnabled !== false && event.emailNotificationsEnabled !== false) {
      const heading = input.updated ? "Sua resposta foi atualizada" : message.subject;
      jobs.push(sendNotificationEmail(smtp, {
        to: account.email, subject: heading + " — ConvitePlus",
        ...render(heading, [`Olá, ${input.name}!`, `Evento: ${event.eventName}. Resposta: ${message.label}.`, message.body, detail, ...eventDetails], `${appUrl}/convidado`),
      }));
    }
    const members = event.organizationId && event.emailNotificationsEnabled !== false ? await OrganizationMemberDB.find({ organizationId: event.organizationId, active: true, role: "owner" }).select("userId").lean() : [];
    const owners = await UserDB.find({ _id: { $in: members.map(member => member.userId) }, role: "organizer", active: true, emailVerifiedAt: { $type: "date" } }).select("login").lean();
    const heading = input.updated ? "Resposta de convidado atualizada" : "Nova resposta de convidado";
    for (const email of new Set(owners.map(owner => owner.login))) {
      jobs.push(sendNotificationEmail(smtp, {
        to: email, subject: heading + " — ConvitePlus",
        ...render(heading, [`${input.name} respondeu ao evento ${event.eventName}.`, `Resposta: ${message.label}.`, detail], `${appUrl}/organizador/eventos/${input.eventId}/confirmacoes`),
      }));
    }
    for (const result of await Promise.allSettled(jobs)) {
      if (result.status === "rejected") console.error("Falha no e-mail de resposta RSVP:", result.reason);
    }
  } catch (error) {
    console.error("Falha ao preparar e-mails de resposta RSVP:", error);
  }
}
