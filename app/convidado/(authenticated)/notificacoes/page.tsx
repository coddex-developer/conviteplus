import { NotificationCenter } from "@/components/notifications/notification-center";
import { AppPage } from "@/components/ui/app-surfaces";

export default async function Page({ searchParams }: { searchParams: Promise<{ preferencias?: string }> }) {
  const query = await searchParams;
  return <AppPage as="section"><NotificationCenter role="guest" initialPreferencesOpen={query.preferencias === "1"} /></AppPage>;
}
