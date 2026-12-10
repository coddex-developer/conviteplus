const LOGO_PATH = "/api/public/brand-logo?variant=email";
const LOGO_WIDTH = 120;

/** Marcador usado pelos templates; substituído pela logo oficial no envio e nas prévias. */
export const BRAND_LOGO_PLACEHOLDER = "<!--conviteplus-logo-->";
export const BRAND_LOGO_PATH = LOGO_PATH;

/** Cabeçalho com a logo oficial; sem domínio configurado, mantém a identificação textual legível. */
export function brandLogoHtml(origin: string | null) {
  if (!origin) {
    return '<span style="font-size:20px;font-weight:700;color:#5b46e0;">Convite<span style="color:#1a1a1a;">Plus</span></span>';
  }
  const src = origin + LOGO_PATH;
  return `<a href="${origin}" style="text-decoration:none;"><img src="${src}" alt="ConvitePlus" width="${LOGO_WIDTH}" style="display:block;border:0;outline:none;height:auto;width:${LOGO_WIDTH}px;max-width:${LOGO_WIDTH}px;font-size:18px;font-weight:700;color:#5b46e0;" /></a>`;
}

/** Prévia no navegador: usa o mesmo cabeçalho dos e-mails reais com o domínio atual. */
export function previewWithBrandLogo(html: string, origin: string) {
  return html.replace(BRAND_LOGO_PLACEHOLDER, brandLogoHtml(origin));
}
