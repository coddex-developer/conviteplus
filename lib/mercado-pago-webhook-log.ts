import WebhookEventDB from "@/models/WebhookEventDB";

type Entry = { mode: "test" | "production"; type: string; resourceId: string; requestId: string };

/** Registro de diagnóstico; nunca bloqueia nem altera o processamento da notificação. */
export async function startWebhookEvent(entry: Entry) {
  try {
    const now = new Date();
    const row = await WebhookEventDB.findOneAndUpdate(
      { mode: entry.mode, requestId: entry.requestId, resourceId: entry.resourceId },
      { $setOnInsert: { type: entry.type, firstReceivedAt: now }, $set: { lastReceivedAt: now }, $inc: { attempts: 1 } },
      { upsert: true, new: true },
    ).select("_id").lean();
    return row?._id ?? null;
  } catch {
    return null;
  }
}

export async function finishWebhookEvent(id: unknown, result: "processed" | "failed", error?: unknown) {
  if (!id) return;
  try {
    await WebhookEventDB.updateOne({ _id: id }, {
      $set: { result, ...(result === "failed" ? { error: error instanceof Error ? error.message.slice(0, 200) : "Falha no processamento." } : {}) },
    });
  } catch {
    // diagnóstico é best-effort
  }
}
