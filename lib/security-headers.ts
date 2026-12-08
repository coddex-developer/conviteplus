// Report-only until the legitimate Next hydration scripts, editor styles,
// payment, OAuth and map flows have been exercised in a preview deployment.
// No report endpoint: do not send URLs or invitation tokens to third parties.
export const reportOnlyCsp = [
 "default-src 'self'",
 "base-uri 'self'",
 "object-src 'none'",
 "frame-ancestors 'none'",
 "script-src 'self' https://accounts.google.com https://maps.googleapis.com https://maps.gstatic.com https://sdk.mercadopago.com https://www.mercadopago.com",
 "style-src 'self' https://fonts.googleapis.com https://accounts.google.com",
 "font-src 'self' https://fonts.gstatic.com data:",
 "img-src 'self' https: data: blob:",
 "connect-src 'self' https://api.cloudinary.com https://api.mercadopago.com https://accounts.google.com https://oauth2.googleapis.com https://maps.googleapis.com",
 "frame-src 'self' https://accounts.google.com https://www.google.com https://maps.google.com https://www.mercadopago.com https://www.mercadopago.com.br",
 "worker-src 'self' blob:",
 "form-action 'self' https://accounts.google.com https://www.mercadopago.com https://www.mercadopago.com.br",
].join("; ");

export function globalSecurityHeaders(production: boolean) {
 return [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  ...(production ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }] : []),
  ...(production ? [{ key: "Content-Security-Policy-Report-Only", value: reportOnlyCsp }] : []),
 ];
}
