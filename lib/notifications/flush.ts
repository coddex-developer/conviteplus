import { after } from "next/server";
import { processOutbox } from "@/lib/notifications/outbox";

/** Processa o outbox logo após a resposta; se não houver contexto de requisição, o cron recupera os registros. */
export function flushOutboxSoon(limit = 10) {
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
