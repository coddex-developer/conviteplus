import { scheduleFunnelNotifications } from "@/lib/notifications/funnel";
import { processOutbox } from "@/lib/notifications/outbox";

/** Agenda o funil e processa o outbox; falhas aqui nunca derrubam o cron que o chamou. */
export async function runAutomationCycle(limit = 50) {
  try {
    const scheduled = await scheduleFunnelNotifications();
    const { processed } = await processOutbox({ limit });
    return { ran: true, scheduled, processed };
  } catch (error) {
    console.error("Erro no ciclo de automações:", error instanceof Error ? error.message : "desconhecido");
    return { ran: false, scheduled: {}, processed: 0 };
  }
}
