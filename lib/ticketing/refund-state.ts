/** Payment disputes are not interchangeable with confirmed voluntary refunds. */
export function refundedPaymentState(status: string, refundedCents: number, grossCents: number) {
  if (status === "charged_back" || status === "in_mediation") return {status,fullRefund:false,issue:"none"};
  const fullRefund = (status === "approved" || status === "refunded") && grossCents > 0 && refundedCents === grossCents;
  return fullRefund ? {status:"refunded",fullRefund:true,issue:"none"} : {status:"review",fullRefund:false,issue:"partial_refund"};
}
