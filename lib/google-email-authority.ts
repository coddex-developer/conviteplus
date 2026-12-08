/** A verified Google token is not proof of current ownership of an external mailbox. */
export function googleEmailIsAuthoritative(email: string, hostedDomain: unknown) {
  const normalized = email.toLowerCase();
  return normalized.endsWith("@gmail.com") ||
    (typeof hostedDomain === "string" && hostedDomain.toLowerCase() === normalized.split("@")[1]);
}
