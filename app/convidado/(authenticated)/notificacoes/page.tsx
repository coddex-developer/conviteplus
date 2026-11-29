import { GuestNotificationBell } from "@/components/guest/guest-notification-bell";
import { PageHeader } from "@/components/ui/page-header";

export default function Page() {
  return (
    <main className="mx-auto max-w-4xl space-y-5 px-4 py-8">
      <PageHeader eyebrow="Atualizações" title="Notificações" description="Acompanhe convites, respostas e novas atualizações." />
      <GuestNotificationBell fullPage />
    </main>
  );
}
