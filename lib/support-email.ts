import { getAdminSettingsRecord, getSmtpSettings } from "@/lib/admin-settings";
import { isSmtpConfigured, sendNotificationEmail } from "@/lib/smtp";
import { supportEmailPath } from "@/lib/support-display";
import GuestAccountDB from "@/models/GuestAccountDB";
import SupportTicketDB, { type SupportTicket } from "@/models/SupportTicketDB";
import UserDB from "@/models/UserDB";

type TicketForEmail = Pick<SupportTicket, "subject" | "requesterId" | "requesterRole" | "requesterName"> & { _id: unknown };

function escapeHtml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export async function sendSupportEmail(ticket: TicketForEmail, event: "opened" | "requester_message" | "admin_message") {
  try {
    const [settings, smtp] = await Promise.all([getAdminSettingsRecord(), getSmtpSettings()]);
    if (!isSmtpConfigured(smtp)) return;
    const deploymentDomain = process.env.VERCEL_ENV === "production" && process.env.VERCEL_PROJECT_PRODUCTION_URL;
    const base = process.env.PUBLIC_APP_URL || settings?.publicAppUrl || (deploymentDomain ? `https://${deploymentDomain}` : "");
    if (!base) {
      console.warn("O e-mail de suporte precisa da URL pública do aplicativo.");
      return;
    }

    const toAdmin = event !== "admin_message";
    const name = ticket.requesterName || (ticket.requesterRole === "guest" ? "Um convidado" : "Um organizador");
    const role = toAdmin ? "admin" : ticket.requesterRole;
    let suspended = false;
    let to = process.env.SUPPORT_ADMIN_EMAIL || settings?.contactEmail || smtp.fromEmail;
    if (!toAdmin) {
      if (ticket.requesterRole === "guest") {
        const guest = await GuestAccountDB.findOne({ _id: ticket.requesterId, emailVerified: true }).select("email active").lean<{ email?: string; active?: boolean }>();
        to = guest?.email ?? "";
        suspended = guest?.active === false;
      } else {
        const organizer = await UserDB.findOne({ _id: ticket.requesterId, role: "organizer", emailVerifiedAt: { $type: "date" } }).select("login active").lean<{ login?: string; active?: boolean }>();
        to = organizer?.login ?? "";
        suspended = organizer?.active === false;
      }
    }
    if (!to) return;

    const link = new URL(suspended && !toAdmin ? "/conta/suspensa?tipo=" + ticket.requesterRole : supportEmailPath(role, String(ticket._id)), base);
    if (!["https:", "http:"].includes(link.protocol)) return;
    const title = event === "opened" ? `${name} abriu um novo chamado` :
      toAdmin ? `${name} enviou uma nova mensagem` : "O suporte enviou uma nova mensagem";
    const button = suspended ? "Consultar atendimento" : role === "guest" ? "Abrir chat no meu painel" : "Abrir conversa";
    const action = `<table role="presentation" cellpadding="0" cellspacing="0"><tr><td bgcolor="#315bb1" style="border-radius:9px"><a href="${escapeHtml(link.href)}" style="display:inline-block;border:12px solid #315bb1;color:#fff;font-size:16px;text-decoration:none;font-weight:bold">${button}</a></td></tr></table>`;

    // The after() callback may execute after deletion committed. Never send its captured PII then.
    const requesterPresent = ticket.requesterRole === "guest"
      ? await GuestAccountDB.exists({ _id: ticket.requesterId, emailVerified: true, ...(!toAdmin ? { email: to } : {}) })
      : await UserDB.exists({ _id: ticket.requesterId, role: "organizer", emailVerifiedAt: { $type: "date" }, ...(!toAdmin ? { login: to } : {}) });
    if (!requesterPresent || !await SupportTicketDB.exists({ _id: ticket._id, requesterId: ticket.requesterId, requesterRole: ticket.requesterRole })) return;
    await sendNotificationEmail(smtp, {
      to,
      subject: event === "opened" ? "Novo chamado de suporte · ConvitePlus" : "Nova mensagem de suporte · ConvitePlus",
      text: `${title}\n\n${ticket.subject}\n\n${button}: ${link.href}`,
      html: `<div style="background:#f4f6fb;padding:28px 12px;font-family:Arial,sans-serif;color:#25324b"><div style="max-width:540px;margin:auto;background:#fff;border:1px solid #dfe5f0;border-radius:18px;padding:28px"><div style="margin:0 0 18px"><!--conviteplus-logo--></div><h1 style="font-size:22px;margin:0 0 12px">${escapeHtml(title)}</h1><p style="line-height:1.5;margin:0 0 22px">${escapeHtml(ticket.subject)}</p>${action}</div></div>`,
    });
  } catch {
    console.error("Não foi possível enviar o aviso de suporte por e-mail.");
  }
}
