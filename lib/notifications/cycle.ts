import { scheduleFunnelNotifications } from "@/lib/notifications/funnel";
import { processOutbox } from "@/lib/notifications/outbox";

/** Agenda o funil e processa o outbox; falhas aqui nunca derrubam o cron que o chamou. */
export async function runAutomationCycle(limit = 50) {
  try {
    let scheduled: Record<string,number> = {};
    try { scheduled = await scheduleFunnelNotifications(); } catch(error){ console.error("Falha ao agendar funil:",error); }
    const { processed } = await processOutbox({ limit });
    return { ran: true, scheduled, processed };
  } catch (error) {
    console.error("Erro no ciclo de automações:", error instanceof Error ? error.message : "desconhecido");
    return { ran: false, scheduled: {}, processed: 0 };
  }
}
