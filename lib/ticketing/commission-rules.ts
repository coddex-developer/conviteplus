export type CommissionRule={bps:number;minimumPerPaidTicketCents:number};
export function validCommissionRule(rule:CommissionRule){return Number.isSafeInteger(rule.bps)&&rule.bps>=0&&rule.bps<=10000&&Number.isSafeInteger(rule.minimumPerPaidTicketCents)&&rule.minimumPerPaidTicketCents>=0&&rule.minimumPerPaidTicketCents<=99999999;}
export function calculateTicketCommission(lines:readonly {unitPriceCents:number;quantity:number}[],rule:CommissionRule){
 if(!validCommissionRule(rule)||!lines.length||lines.length>100)throw Error("INVALID_COMMISSION");
 let grossCents=0,feeCents=0;
 for(const line of lines){if(!Number.isSafeInteger(line.unitPriceCents)||line.unitPriceCents<0||line.unitPriceCents>99999999||!Number.isSafeInteger(line.quantity)||line.quantity<1||line.quantity>100)throw Error("INVALID_LINE");
 const gross=line.unitPriceCents*line.quantity;grossCents+=gross;if(grossCents>99999999)throw Error("INVALID_TOTAL");
 feeCents+=Math.max(Math.floor(gross*rule.bps/10000),Math.min(gross,rule.minimumPerPaidTicketCents*line.quantity));}
 return {grossCents,feeCents};
}
