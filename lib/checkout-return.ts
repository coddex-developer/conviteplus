import { createHash, randomBytes } from "node:crypto";

export const checkoutOrderId = /^[a-f0-9]{24}$/i;
export const mercadoPagoPaymentId = /^[0-9]{1,20}$/;
export const checkoutReturnToken = /^[A-Za-z0-9_-]{43}$/;

export function checkoutPath(orderId: string, paymentId?: string | null) {
  const path = `/organizador/checkout/${orderId}`;
  return paymentId && mercadoPagoPaymentId.test(paymentId) ? `${path}?payment_id=${paymentId}` : path;
}

export function createCheckoutReturnToken() {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: createHash("sha256").update(token).digest("hex") };
}

export function hashCheckoutReturnToken(token: string | null) {
  return token && checkoutReturnToken.test(token)
    ? createHash("sha256").update(token).digest("hex")
    : null;
}
