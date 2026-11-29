export function googleProfileName(value: unknown) {
  return typeof value === "string" ? value.trim().slice(0, 100) : "";
}

export function googleProfilePicture(value: unknown) {
  if (typeof value !== "string" || !value || value.length > 2048) return "";
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname.endsWith(".googleusercontent.com") &&
      !url.username && !url.password && !url.port
      ? url.href
      : "";
  } catch {
    return "";
  }
}
