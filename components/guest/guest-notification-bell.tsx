"use client";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { NotificationCenter } from "@/components/notifications/notification-center";
export function GuestNotificationBell({ fullPage = false }: { fullPage?: boolean } = {}) {
  return fullPage ? <NotificationCenter role="guest" /> : <NotificationBell role="guest" />;
}
