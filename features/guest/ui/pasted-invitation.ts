/** Accept one invitation, including the standard copy/share message. */
export function pastedInvitation(value: string, origin: string): string | null {
  const links = value.match(/https?:\/\/[^\s<>"']+/gi);
  if (links?.length !== 1) return null;
  try {
    const url = new URL(links[0].replace(/[.,;!)}\]]+$/, ""));
    if (url.username || url.password) return null;
    if (![origin, "https://conviteplus.online", "https://www.conviteplus.online"].includes(url.origin)) return null;
    const path = url.pathname.replace(/\/$/, "");
    if (/^\/e\/[a-zA-Z0-9-]{1,80}$/.test(path)) return path;
    if (!/^\/convite\/[a-fA-F0-9]{24}$/.test(path)) return null;
    const tokens = url.searchParams.getAll("token");
    if (tokens.length !== 1 || !tokens[0].trim()) return null;
    return path + "?token=" + encodeURIComponent(tokens[0]);
  } catch {
    return null;
  }
}
