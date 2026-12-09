"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { BellRing, Smartphone } from "lucide-react";
import { ControlButton } from "@/components/ui/controls";
import type { NotificationRole } from "@/lib/notification-center/types";
import type { NotificationPushStatus } from "@/lib/notification-center/preferences-types";
import { notificationRequest } from "./notification-utils";
import styles from "./notification-center.module.css";

function publicKeyBytes(value: string) {
  const padding = "=".repeat((4 - value.length % 4) % 4);
  const bytes = atob((value + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bytes, character => character.charCodeAt(0));
}

const subscribeCapabilities = () => () => {};
const browserSupportsPush = () => window.isSecureContext && "Notification" in window && "serviceWorker" in navigator && "PushManager" in window;
export function NotificationPushDevice({ role, status, onEnrolled, onStatus, onBusyChange, disabled = false }: { role: NotificationRole; status: NotificationPushStatus; onEnrolled: () => void; onStatus: (status: NotificationPushStatus) => void; onBusyChange: (busy: boolean) => void; disabled?: boolean }) {
  const supported = useSyncExternalStore(subscribeCapabilities, browserSupportsPush, () => false);
  const [busy, setBusy] = useState(false);
  const [hasSubscription, setHasSubscription] = useState(false), [message, setMessage] = useState("");
  useEffect(() => {
    let active = true;
    const available = window.isSecureContext && "Notification" in window && "serviceWorker" in navigator && "PushManager" in window;
    if (available) navigator.serviceWorker.getRegistration("/").then(registration => registration?.pushManager.getSubscription()).then(subscription => { if (active) setHasSubscription(Boolean(subscription)); }).catch(() => {});
    return () => { active = false; };
  }, []);
  async function enable() {
    if (!supported || busy || disabled) return;
    // The browser permission prompt must be called directly from the user's click.
    const permission = Notification.requestPermission();
    setBusy(true); onBusyChange(true); setMessage("");
    try {
      if (await permission !== "granted") throw new Error("Permita notificações nas configurações deste navegador para ativá-las aqui.");
      const prepared = await notificationRequest<NotificationPushStatus>(`/api/notification-center/push?role=${role}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "prepare" }) });
      if (!prepared.available || !prepared.publicKey) throw new Error("As notificações neste dispositivo estão temporariamente indisponíveis.");
      await navigator.serviceWorker.register("/notification-sw.js", { scope: "/" });
      const registration = await navigator.serviceWorker.ready;
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKeyBytes(prepared.publicKey) });
      const next = await notificationRequest<NotificationPushStatus>(`/api/notification-center/push?role=${role}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ subscription: subscription.toJSON(), deviceName: "Dispositivo pessoal" }) });
      setHasSubscription(true); onStatus(next); onEnrolled(); setMessage("Pronto. Este dispositivo está vinculado a esta conta para receber notificações.");
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "Não foi possível ativar este dispositivo."); }
    finally { setBusy(false); onBusyChange(false); }
  }
  async function disable() {
    if (busy || disabled) return;
    setBusy(true); onBusyChange(true); setMessage("");
    try {
      const registration = await navigator.serviceWorker.getRegistration("/");
      const subscription = await registration?.pushManager.getSubscription();
      if (!subscription) { setHasSubscription(false); return; }
      const result = await notificationRequest<{ removed: boolean; status: NotificationPushStatus }>(`/api/notification-center/push?role=${role}`, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: subscription.endpoint }) });
      // An endpoint can have been transferred to another signed-in account.
      if (result.removed) { await subscription.unsubscribe(); setHasSubscription(false); }
      onStatus(result.status);
      setMessage(result.removed ? "Notificações desativadas neste dispositivo." : "Este dispositivo não está vinculado a esta conta.");
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "Não foi possível desativar este dispositivo."); }
    finally { setBusy(false); onBusyChange(false); }
  }
  return <div>
    <div className={styles.detailActions}>
      <ControlButton type="button" className={styles.action} disabled={!supported || !status.available || busy || disabled} onClick={() => { void enable(); }}><BellRing size={16} aria-hidden="true" />{busy ? "Aguarde…" : "Ativar neste dispositivo"}</ControlButton>
      {hasSubscription && <ControlButton type="button" className={styles.textButton} disabled={busy || disabled} onClick={() => { void disable(); }}>Desativar neste dispositivo</ControlButton>}
    </div>
    <p className={styles.hint}><Smartphone size={13} className="mr-1 inline" aria-hidden="true" />{status.deviceCount === 1 ? "1 dispositivo cadastrado nesta conta." : `${status.deviceCount} dispositivos cadastrados nesta conta.`}</p>
    {supported === false && <p className={styles.hint}>Este navegador não oferece notificações neste modo. No iPhone, adicione o ConvitePlus à Tela de Início e abra por esse atalho para ativar.</p>}
    {!status.available && <p className={styles.hint}>O envio de notificações para dispositivos ainda não está disponível neste ambiente.</p>}
    {message && <p className={styles.status} role="status">{message}</p>}
  </div>;
}
