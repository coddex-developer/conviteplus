/** Retry only an explicit, side-effect-free MFA denial, once, with the same request intent. */
export async function withFinancialConfirmation(
  send: () => Promise<Response>,
  confirm: () => Promise<boolean>,
): Promise<Response | null> {
  const response = await send();
  if (response.status !== 403) return response;
  const data = await response.clone().json().catch(() => null) as { code?: unknown } | null;
  if (data?.code !== "MFA_REQUIRED" && data?.code !== "MFA_ENROLLMENT_REQUIRED") return response;
  if (!await confirm()) return null;
  return send();
}
