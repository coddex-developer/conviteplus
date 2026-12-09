/** Only deployment configuration can select a preview callback origin. */
function origin(value: string | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.username || url.password || url.search || url.hash || url.pathname !== "/") return null;
    if (url.protocol === "https:" || (url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))) return url.origin;
  } catch {}
  return null;
}
export function googleOrganizerOrigin(configured: string, requestOrigin: string) {
  const request = origin(requestOrigin);
  if (request && ["localhost", "127.0.0.1"].includes(new URL(request).hostname) && process.env.VERCEL !== "1") return request;
  if (process.env.VERCEL_ENV === "preview") {
    const preview = origin(process.env.GOOGLE_OAUTH_PREVIEW_ORIGIN || (process.env.VERCEL_BRANCH_URL ? "https://" + process.env.VERCEL_BRANCH_URL : undefined));
    return preview?.startsWith("https://") ? preview : null;
  }
  return origin(configured);
}
