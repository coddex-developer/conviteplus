import { GuestNotificationBell } from "@/components/guest/guest-notification-bell";

export default function Page() {
  return (
    <main className="mx-auto max-w-4xl space-y-4 px-4 py-8">
      <h1 className="font-heading text-3xl font-semibold">Notificações</h1>
      <GuestNotificationBell fullPage />
    </main>
  );
}
