import { after } from "next/server";
import type { NotificationDeliveryScope } from "./delivery";

/** Run after the business transaction's response; durable state is recovered by the cron. */
export function flushNotificationDeliveriesSoon(scope?: NotificationDeliveryScope, limit = 10) {
  try {
    after(async () => {
      try {
        const { processNotificationDeliveries } = await import("./delivery");
        await processNotificationDeliveries({ limit, scope, wake: Boolean(scope) });
      } catch {
        // No endpoint, content, key, email or other recipient data is logged.
      }
    });
  } catch {
    // Command-line callers have no response lifecycle. The cron can recover them.
  }
}
