import { BRAND_LOGO_PATH, BRAND_LOGO_PLACEHOLDER, brandLogoHtml } from "@/lib/email-brand-shared";

export { BRAND_LOGO_PLACEHOLDER, brandLogoHtml };

function normalizeOrigin(raw: string | null | undefined) {
  try {
    const url = new URL(raw ?? "");
    return url.protocol === "https:" || url.protocol === "http:" ? url.origin : null;
  } catch {
    return null;
  }
}

/** Domínio público confiável do servidor (nunca derivado de entrada do usuário). */
export async function resolveBrandOrigin() {
  const fromEnv = normalizeOrigin(process.env.PUBLIC_APP_URL)
    ?? normalizeOrigin(process.env.MERCADO_PAGO_CHECKOUT_ORIGIN)
    ?? normalizeOrigin(process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
  if (fromEnv) return fromEnv;
  try {
    const { getAdminSettingsRecord } = await import("@/lib/admin-settings");
    return normalizeOrigin((await getAdminSettingsRecord())?.publicAppUrl);
  } catch {
    return null;
  }
}

/** Garante a logo em qualquer e-mail: troca o marcador do template ou injeta o cabeçalho após <body>. */
export async function applyBrandLogo(html: string) {
  const logo = brandLogoHtml(await resolveBrandOrigin());
  if (html.includes(BRAND_LOGO_PLACEHOLDER)) return html.replace(BRAND_LOGO_PLACEHOLDER, logo);
  if (html.includes(BRAND_LOGO_PATH)) return html;
  if (html.includes("/images/logo.png")) return html.replaceAll("/images/logo.png", BRAND_LOGO_PATH);
  const header = `<div style="text-align:center;padding:20px 12px 0;">${logo}</div>`;
  const body = /<body[^>]*>/i.exec(html);
  return body ? html.slice(0, body.index + body[0].length) + header + html.slice(body.index + body[0].length) : header + html;
}
