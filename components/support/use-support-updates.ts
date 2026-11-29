"use client";

import { useEffect } from "react";
import type { SupportRole } from "@/lib/support-display";

type Connection = {
  listeners: Set<() => void>;
  socket?: WebSocket;
  retry?: number;
  connected: boolean;
  delay: number;
};

const connections = new Map<SupportRole, Connection>();

export function notifySupport(role: SupportRole) {
  for (const listener of connections.get(role)?.listeners ?? []) listener();
}

function connect(role: SupportRole, connection: Connection) {
  const url = new URL("/api/atendimento/tempo-real", window.location.href);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  url.searchParams.set("role", role);
  const socket = new WebSocket(url);
  connection.socket = socket;
  socket.onopen = () => {
    connection.connected = true;
    notifySupport(role);
  };
  socket.onmessage = (event) => {
    if (event.data !== "updated") return;
    connection.delay = 1_000;
    notifySupport(role);
  };
  socket.onclose = () => {
    connection.connected = false;
    if (!connection.listeners.size) return;
    connection.retry = window.setTimeout(() => connect(role, connection), connection.delay);
    connection.delay = Math.min(30_000, connection.delay * 2);
  };
}

export function useSupportUpdates(role: SupportRole, refresh: () => void, pollMs = 8_000, enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    let connection = connections.get(role);
    if (!connection) {
      connection = { listeners: new Set(), connected: false, delay: 1_000 };
      connections.set(role, connection);
      connect(role, connection);
    }
    const current = connection;
    current.listeners.add(refresh);
    refresh();

    const timer = window.setInterval(() => {
      if (!current.connected && document.visibilityState === "visible") refresh();
    }, pollMs);
    const sync = window.setInterval(() => {
      if (current.connected && document.visibilityState === "visible") refresh();
    }, 45_000);
    const onVisible = () => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      window.clearInterval(sync);
      document.removeEventListener("visibilitychange", onVisible);
      current.listeners.delete(refresh);
      if (!current.listeners.size) {
        window.clearTimeout(current.retry);
        current.socket?.close();
        connections.delete(role);
      }
    };
  }, [role, refresh, pollMs, enabled]);
}
