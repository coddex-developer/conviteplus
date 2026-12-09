import { after } from "next/server";
import { processOutbox } from "@/lib/notifications/outbox";
import { flushNotificationDeliveriesSoon } from "@/lib/notification-center/flush";

/** Processa o outbox logo após a resposta; se não houver contexto de requisição, o cron recupera os registros. */
export function flushOutboxSoon(limit = 10) {
  flushNotificationDeliveriesSoon(undefined, limit);
  try {
    after(async () => {
      try {
        await processOutbox({ limit });
      } catch {
        // registros permanecem agendados e são recuperados pelo cron
      }
    });
  } catch {
    // fora de uma requisição: o cron processa
  }
}
