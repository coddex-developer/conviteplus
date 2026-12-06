import { getAdminSettingsRecord, getSmtpSettings } from "@/lib/admin-settings";
import { buildEmailHtml, emailBodyToHtml } from "@/lib/email-notifications";
import { isSmtpConfigured, sendNotificationEmail } from "@/lib/smtp";

export type AccessEmailResult = "sent" | "unavailable" | "failed";
export async function sendAccountAccessEmail(input: { role: "organizer" | "guest"; email?: string | null; active: boolean }): Promise<AccessEmailResult> {
  if (!input.email) return "unavailable";
  try {
    const [settings, smtp] = await Promise.all([getAdminSettingsRecord(), getSmtpSettings()]);
    const domain = process.env.VERCEL_ENV === "production" && process.env.VERCEL_PROJECT_PRODUCTION_URL;
    const base = process.env.PUBLIC_APP_URL || settings?.publicAppUrl || (domain ? "https://" + domain : "");
    if (!base || !isSmtpConfigured(smtp)) return "unavailable";
    const origin = new URL(base);
    if (origin.protocol !== "https:" && !(origin.protocol === "http:" && origin.hostname === "localhost")) return "unavailable";
    const title = input.active ? "Sua conta foi reativada" : "Sua conta foi suspensa";
    const at = new Intl.DateTimeFormat("pt-BR", { dateStyle: "long", timeStyle: "short", timeZone: "America/Sao_Paulo" }).format(new Date());
    const link = new URL(input.active ? (input.role === "organizer" ? "/entrar" : "/convidado/entrar") : "/conta/suspensa?tipo=" + input.role, origin).href;
    const text = [title + " no ConvitePlus.", "Alteração registrada em " + at + " (horário de Brasília).", input.active ? "Você já pode entrar novamente com seu método habitual de acesso." : "O acesso à conta foi interrompido. Seus dados foram preservados. Para solicitar uma revisão, acesse o atendimento exclusivo para contas suspensas."].join("\n\n");
    await sendNotificationEmail(smtp, { to: input.email, subject: title + " · ConvitePlus", text: text + "\n\n" + link,
      html: buildEmailHtml(emailBodyToHtml(text), link, { logoOrigin: origin.href, buttonLabel: input.active ? "Acessar minha conta" : "Solicitar revisão" }) });
    return "sent";
  } catch (error) {
    console.error("Falha ao enviar aviso de alteração de acesso:", error);
    return "failed";
  }
}
