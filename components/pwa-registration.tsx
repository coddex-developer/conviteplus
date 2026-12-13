"use client";

import { useEffect } from "react";

export function PwaRegistration() {
  useEffect(() => {
    if (!window.isSecureContext || !("serviceWorker" in navigator)) return;

    // Reuse the notification worker. Registration never requests notification
    // permission, subscribes to push, or caches private data.
    void navigator.serviceWorker.register("/notification-sw.js", { scope: "/" }).catch(() => {
      // The site remains usable when the browser disallows service workers.
    });

    // Leave browser-managed installation promotion untouched. In particular,
    // do not cancel beforeinstallprompt or attempt to prompt without a gesture.
  }, []);

  return null;
}
