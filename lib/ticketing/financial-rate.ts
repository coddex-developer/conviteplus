import TicketScanRateDB from "@/models/TicketScanRateDB";
export async function allowFinancialAction(action: string, subject: string, limit: number, now = Date.now()) {
  const minute = Math.floor(now / 60000);
  const _id = "finance:" + action + ":" + subject + ":" + minute;
  const delta = { $inc: { count: 1 } };
  try {
    const row = await TicketScanRateDB.findOneAndUpdate({ _id }, { ...delta, $setOnInsert: { expiresAt: new Date((minute + 2) * 60000) } }, { upsert: true, new: true, setDefaultsOnInsert: false });
    return Boolean(row && row.count <= limit);
  } catch (error) {
    if (!error || typeof error !== "object" || !("code" in error) || error.code !== 11000) throw error;
    const row = await TicketScanRateDB.findOneAndUpdate({ _id }, delta, { new: true });
    return Boolean(row && row.count <= limit);
  }
}
