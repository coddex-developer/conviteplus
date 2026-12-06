import TicketScanRateDB from "@/models/TicketScanRateDB";
export const CHECK_IN_LIMIT_PER_MINUTE = 180;
export async function allowTicketScan(organizationId: string, userId: string, now = Date.now()) {
  const minute = Math.floor(now / 60_000);
  const key = organizationId + ":" + userId + ":" + minute;
  const update = { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date((minute + 2) * 60_000) } };
  try {
    const bucket = await TicketScanRateDB.findOneAndUpdate({ _id: key }, update, { upsert: true, new: true, setDefaultsOnInsert: false });
    return Boolean(bucket && bucket.count <= CHECK_IN_LIMIT_PER_MINUTE);
  } catch (error) {
    if (!error || typeof error !== "object" || !("code" in error) || error.code !== 11000) throw error;
    // A competing request may have created the indexed bucket concurrently.
    const bucket = await TicketScanRateDB.findOneAndUpdate({ _id: key }, { $inc: { count: 1 } }, { new: true });
    return Boolean(bucket && bucket.count <= CHECK_IN_LIMIT_PER_MINUTE);
  }
}
