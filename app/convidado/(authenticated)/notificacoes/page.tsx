import { GuestNotificationBell } from "@/components/guest/guest-notification-bell";
import { PageHeader } from "@/components/ui/page-header";
import { AppPage } from "@/components/ui/app-surfaces";

export default function Page() {
  return (
    <AppPage className="space-y-5">
      <PageHeader eyebrow="Atualizações" title="Notificações" description="Acompanhe respostas, decisões do organizador e mensagens de atendimento. Abra o evento para consultar os detalhes." />
      <GuestNotificationBell fullPage />
    </AppPage>
  );
}
