export function publicSiteOrigin() {
  const host = process.env.VERCEL_ENV === "production" ? process.env.VERCEL_PROJECT_PRODUCTION_URL : undefined;
  const raw = process.env.PUBLIC_APP_URL || (host ? `https://${host}` : "");
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && !url.username && !url.password && url.pathname === "/" && !url.search && !url.hash ? url.origin : null;
  } catch { return null; }
}
export const homeTitle = "Convites digitais personalizados com confirmação de presença | ConvitePlus";
export const homeDescription = "Crie convites digitais para casamentos, aniversários, chá de bebê e outras celebrações. Personalize, compartilhe por link e acompanhe confirmações de presença.";
