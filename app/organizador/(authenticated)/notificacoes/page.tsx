import { NotificationCenter } from "@/components/notifications/notification-center";
import { AppPage } from "@/components/ui/app-surfaces";
import { requireOrganizerPage } from "@/lib/organizer-page";
import type { NotificationCategory } from "@/lib/notification-center/types";

export default async function Page({ searchParams }: { searchParams: Promise<{ tipo?: string; leitura?: string; preferencias?: string }> }) {
  await requireOrganizerPage();
  const raw = await searchParams;
  const legacyCategories: Record<string, NotificationCategory> = { pedidos: "requests", convidados: "activity", assinatura: "billing", suporte: "support" };
  const category = typeof raw.tipo === "string" ? legacyCategories[raw.tipo] ?? "all" : "all";
  return <AppPage as="section"><NotificationCenter role="organizer" initialCategory={category} initialFilter={raw.leitura === "nao-lidas" ? "unread" : "all"} initialPreferencesOpen={raw.preferencias === "1"} /></AppPage>;
}
