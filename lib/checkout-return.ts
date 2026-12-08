import { createHash, randomBytes } from "node:crypto";
export { checkoutOrderId, mercadoPagoPaymentId, checkoutPath } from "@/lib/checkout-return-path";

export const checkoutReturnToken = /^[A-Za-z0-9_-]{43}$/;

export function createCheckoutReturnToken() {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: createHash("sha256").update(token).digest("hex") };
}

export function hashCheckoutReturnToken(token: string | null) {
  return token && checkoutReturnToken.test(token)
    ? createHash("sha256").update(token).digest("hex")
    : null;
}
