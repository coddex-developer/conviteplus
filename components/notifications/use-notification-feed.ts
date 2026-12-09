"use client";

import { useCallback, useEffect, useState } from "react";
import type { NotificationCategory, NotificationFeed, NotificationFilter, NotificationRole } from "@/lib/notification-center/types";
import { notificationRequest } from "./notification-utils";

type Query = { category: NotificationCategory | "all"; filter: NotificationFilter; q: string; page: number; pageSize: number };
export function useNotificationFeed(role: NotificationRole, query: Query) {
  const [snapshot, setSnapshot] = useState<{ data: NotificationFeed | null; error: string; key: string }>({ data: null, error: "", key: "" });
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision(value => value + 1), []);
  const { category, filter, q, page, pageSize } = query;
  const key = JSON.stringify([role, category, filter, q, page, pageSize, revision]);
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ role, category, filter, q, page: String(page), pageSize: String(pageSize) });
    notificationRequest<NotificationFeed>(`/api/notification-center?${params}`, { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setSnapshot({ data, error: "", key }); })
      .catch((reason: unknown) => { if (!controller.signal.aborted) setSnapshot(current => ({ ...current, key, error: reason instanceof Error ? reason.message : "Não foi possível carregar as notificações." })); });
    return () => controller.abort();
  }, [role, category, filter, q, page, pageSize, revision, key]);
  useEffect(() => {
    const onChange = (event: Event) => { if ((event as CustomEvent<{ role?: string }>).detail?.role === role) refresh(); };
    const onFocus = () => { if (document.visibilityState === "visible") refresh(); };
    const interval = window.setInterval(onFocus, 60_000);
    window.addEventListener("conviteplus:notifications-changed", onChange);
    window.addEventListener("focus", onFocus);
    window.addEventListener("conviteplus:billing-changed", onFocus);
    window.addEventListener("conviteplus:rsvp-notices-read", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("conviteplus:notifications-changed", onChange);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("conviteplus:billing-changed", onFocus);
      window.removeEventListener("conviteplus:rsvp-notices-read", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [role, refresh]);
  // A query change hides the stale page before effects run, avoiding mismatched actions.
  return { data: snapshot.data, error: snapshot.key === key ? snapshot.error : "", loading: snapshot.key !== key, refresh };
}
