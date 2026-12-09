import AdminLoginThrottleDB from "@/models/AdminLoginThrottleDB";

export function adminLoginBackoffSeconds(failures: number) {
  return failures < 3 ? 0 : Math.min(900, 30 * 2 ** Math.min(5, failures - 3));
}

export async function adminLoginRetryAfter(subject: string, now = Date.now()) {
  const row = await AdminLoginThrottleDB.findOne({ _id: subject, expiresAt: { $gt: new Date(now) } }).select("blockedUntil").lean<{ blockedUntil?: Date }>();
  return row?.blockedUntil ? Math.max(0, Math.ceil((row.blockedUntil.getTime() - now) / 1000)) : 0;
}

export async function recordAdminLoginFailure(subject: string, now = Date.now()) {
  // Expiry is checked explicitly; security does not wait for the asynchronous TTL monitor.
  await AdminLoginThrottleDB.deleteOne({ _id: subject, expiresAt: { $lte: new Date(now) } });
  const update = { $inc: { failures: 1 }, $set: { expiresAt: new Date(now + 30 * 60_000) } };
  let row;
  try {
    row = await AdminLoginThrottleDB.findOneAndUpdate({ _id: subject }, update, { upsert: true, new: true, setDefaultsOnInsert: false });
  } catch (error) {
    if (!error || typeof error !== "object" || !("code" in error) || error.code !== 11000) throw error;
    row = await AdminLoginThrottleDB.findOneAndUpdate({ _id: subject }, update, { new: true });
  }
  if (!row) return;
  const seconds = adminLoginBackoffSeconds(row.failures);
  // A newer concurrent failure owns the longer delay, so an older result cannot shorten it.
  await AdminLoginThrottleDB.updateOne({ _id: subject, failures: row.failures }, { $max: { blockedUntil: new Date(now + seconds * 1000) } });
}

export async function clearAdminLoginFailures(subject: string) { await AdminLoginThrottleDB.deleteOne({ _id: subject }); }
