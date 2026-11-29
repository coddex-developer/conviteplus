export const checkoutOrderId = /^[a-f0-9]{24}$/i;
export const mercadoPagoPaymentId = /^[0-9]{1,20}$/;

export function checkoutPath(orderId: string, paymentId?: string | null) {
  const path = `/organizador/checkout/${orderId}`;
  return paymentId && mercadoPagoPaymentId.test(paymentId) ? `${path}?payment_id=${paymentId}` : path;
}
