/** PPR caches Next bootstrap scripts; React/editor styles are inline. See headers.md. */
const scriptHosts = [
  "https://accounts.google.com", "https://maps.googleapis.com", "https://maps.gstatic.com",
  "https://sdk.mercadopago.com", "https://www.mercadopago.com",
  "https://www.googletagmanager.com", "https://connect.facebook.net",
];
function sentryOrigin() {
  try {
    const url = new URL(process.env.NEXT_PUBLIC_SENTRY_DSN ?? "");
    return url.protocol === "https:" && !url.port && /(^|\.)ingest\.[a-z0-9-]+\.sentry\.io$|(^|\.)ingest\.sentry\.io$/.test(url.hostname)
      ? url.origin : null;
  } catch { return null; }
}
export function contentSecurityPolicy({ strictScripts = false, allowEmbedding = false } = {}) {
  const sentry = sentryOrigin();
  return [
    "default-src 'self'", "base-uri 'self'", "object-src 'none'",
    `frame-ancestors ${allowEmbedding ? "'self'" : "'none'"}`,
    `script-src 'self' ${strictScripts ? "" : "'unsafe-inline' "}${scriptHosts.join(" ")}`,
    "script-src-attr 'none'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    // Historical invitations permit user-selected HTTPS images. New writes are restricted.
    "img-src 'self' https: data: blob:", "media-src 'self' blob:",
    ["connect-src 'self'", "https://accounts.google.com", "https://oauth2.googleapis.com", "https://maps.googleapis.com", "https://api.mercadopago.com", "https://*.google-analytics.com", "https://*.analytics.google.com", "https://*.googletagmanager.com", "https://*.googleadservices.com", "https://googleads.g.doubleclick.net", "https://www.google.com", "https://www.google.com.br", "https://www.facebook.com", sentry].filter(Boolean).join(" "),
    "frame-src 'self' https://accounts.google.com https://www.google.com https://maps.google.com https://www.mercadopago.com https://www.mercadopago.com.br https://td.doubleclick.net",
    "worker-src 'self' blob:",
    "form-action 'self' https://accounts.google.com https://www.mercadopago.com https://www.mercadopago.com.br",
  ].join("; ");
}
export const reportOnlyCsp = contentSecurityPolicy({ strictScripts: true });
export function globalSecurityHeaders(production: boolean) {
  const reportOnly = process.env.SECURITY_CSP_REPORT_ONLY === "true";
  return [
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
    { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
    ...(production ? [
      { key: "Strict-Transport-Security", value: "max-age=31536000" },
      { key: reportOnly ? "Content-Security-Policy-Report-Only" : "Content-Security-Policy", value: contentSecurityPolicy() },
      ...(!reportOnly ? [{ key: "Content-Security-Policy-Report-Only", value: reportOnlyCsp }] : []),
    ] : []),
  ];
}
