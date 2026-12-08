"use client";
import { AppSurface } from "@/components/ui/app-surfaces";

import { CircleCheck, Clock3, MessageCircle, RotateCcw, Send } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";
import { SupportAvatar } from "@/components/support/support-avatar";
import { notifySupport, useSupportUpdates } from "@/components/support/use-support-updates";
import { supportLabels, type SupportRole } from "@/lib/support-display";
import { formatDateTimeInTimeZone } from "@/lib/timezone";
import { PageSpinner } from "@/components/ui/page-spinner";

type Message = { id: string; text: string; sentAt: string | null; senderRole: SupportRole };
type Conversation = {
  name: string;
  picture?: string | null;
  subject: string;
  status: keyof typeof supportLabels;
  expiresAt: string | null;
  serverNow: number;
  unreadAt?: string | null;
  messages: Message[];
  before: string | null;
};

export function SupportChat({ ticketId, role }: { ticketId: string; role: SupportRole }) {
  const endpoint = `/api/atendimento/${ticketId}?role=${role}`;
  const [conversation, setConversation] = useState<Conversation>();
  const [deadline, setDeadline] = useState(0);
  const [now, setNow] = useState(Date.now);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [error, setError] = useState("");
  const [history, setHistory] = useState<{ messages: Message[]; before: string | null }>();
  const requestId = useRef<string | undefined>(undefined);
  const loadSequence = useRef(0);
  const scroll = useRef<HTMLDivElement>(null);
  const shouldScroll = useRef(true);
  const readAttempt = useRef<string | null>(null);

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-support-chat-open", "");
    return () => root.removeAttribute("data-support-chat-open");
  }, []);

  const load = useCallback(async () => {
    const sequence = ++loadSequence.current;
    try {
      const response = await fetch(endpoint, { cache: "no-store" });
      const data = await response.json();
      if (sequence !== loadSequence.current) return;
      if (!response.ok) throw new Error(data.message);
      const snapshot = data as Conversation;
      setConversation(snapshot);
      const currentTime = Date.now();
      setNow(currentTime);
      setDeadline(snapshot.expiresAt ? currentTime + new Date(snapshot.expiresAt).getTime() - snapshot.serverNow : 0);
      const unreadAt = snapshot.unreadAt;
      if (unreadAt && readAttempt.current !== unreadAt && document.visibilityState === "visible") {
        readAttempt.current = unreadAt;
        void fetch(endpoint, {
          method: "PATCH", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "read", at: unreadAt }),
        }).then((result) => {
          if (result.ok) notifySupport(role);
          else readAttempt.current = null;
        })
          .catch(() => { readAttempt.current = null; });
      }
    } catch (cause) {
      if (sequence === loadSequence.current) setError(cause instanceof Error ? cause.message : "Não foi possível carregar a conversa.");
    }
  }, [endpoint, role]);

  const refresh = useCallback(() => { void load(); }, [load]);
  useSupportUpdates(role, refresh, 4_000);
  const seconds = Math.max(0, Math.ceil((deadline - now) / 1000));
  useEffect(() => {
    if (!deadline || deadline <= Date.now()) return;
    const timer = window.setInterval(() => {
      const time = Date.now();
      setNow(time);
      if (time >= deadline) window.clearInterval(timer);
    }, 1_000);
    return () => window.clearInterval(timer);
  }, [deadline]);

  const latest = conversation?.messages.at(-1)?.id;
  useEffect(() => {
    const area = scroll.current;
    if (area && shouldScroll.current) area.scrollTop = area.scrollHeight;
  }, [latest]);

  async function change(method: "POST" | "PATCH", body: object) {
    if (pending) return false;
    setPending(true);
    setError("");
    try {
      const response = await fetch(endpoint, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!response.ok) throw new Error((await response.json()).message);
      shouldScroll.current = true;
      notifySupport(role);
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível atualizar a conversa.");
      await load();
      return false;
    } finally {
      setPending(false);
    }
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.trim() || !seconds || pending) return;
    requestId.current ??= crypto.randomUUID();
    if (await change("POST", { text: draft, requestId: requestId.current })) {
      requestId.current = undefined;
      setDraft("");
    }
  }

  async function loadHistory(cursor: string) {
    setLoadingHistory(true);
    try {
      const response = await fetch(`${endpoint}&before=${cursor}`, { cache: "no-store" });
      if (!response.ok) throw new Error("Não foi possível carregar as mensagens anteriores.");
      const older = await response.json() as Conversation;
      shouldScroll.current = false;
      setHistory((previous) => ({ messages: [...older.messages, ...(previous?.messages ?? [])], before: older.before }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível carregar as mensagens anteriores.");
    } finally {
      setLoadingHistory(false);
    }
  }

  if (!conversation) return error
    ? <AppSurface as="div" data-support-chat className="p-6 text-sm text-app-danger-ink" role="alert">{error}</AppSurface>
    : <AppSurface as="div" data-support-chat ><PageSpinner mode="section" label="Carregando conversa" /></AppSurface>;

  const resolved = conversation.status === "resolved";
  const active = !resolved && seconds > 0;
  const cursor = history ? history.before : conversation.before;
  const messages = [...new Map([...(history?.messages ?? []), ...conversation.messages].map((item) => [item.id, item])).values()];
  return (
    <AppSurface as="section" data-support-chat aria-label="Conversa do chamado" className="flex min-w-0 flex-col overflow-hidden">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-app-line p-4 sm:p-5">
        <div className="flex min-w-0 items-start gap-3">
          {role === "admin" ? <SupportAvatar name={conversation.name} picture={conversation.picture} size={40} /> :
            <span className="grid size-10 shrink-0 place-items-center rounded-app-lg bg-app-brand-soft text-app-brand-ink"><MessageCircle aria-hidden="true" className="size-5" /></span>}
          <div className="min-w-0">
            <h2 className="font-heading text-lg font-semibold break-words">{conversation.subject}</h2>
            <p className="text-sm text-app-ink-muted">{role === "admin" ? conversation.name : "Equipe de suporte"}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={active ? "success" : "neutral"}>{active ? "Chat ativo" : supportLabels[conversation.status]}</Badge>
          {active && <span className="inline-flex items-center gap-1 text-xs text-app-ink-muted tabular-nums" title="Tempo restante sem mensagens">
            <Clock3 aria-hidden="true" className="size-3.5" />{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
          </span>}
          {role === "admin" && !resolved && <Button type="button" variant="outline" disabled={pending} onClick={() => void change("PATCH", { action: "resolve" })}>
            <CircleCheck aria-hidden="true" /> Resolver
          </Button>}
        </div>
      </header>

      <div ref={scroll} onScroll={(event) => {
        const area = event.currentTarget;
        shouldScroll.current = area.scrollHeight - area.scrollTop - area.clientHeight < 120;
      }} className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-app-surface-muted/40 p-4 sm:p-5 lg:h-[min(51dvh,34rem)] lg:min-h-52 lg:flex-none">
        {cursor && <Button type="button" variant="outline" disabled={loadingHistory} className="mx-auto mb-4 flex"
          onClick={() => void loadHistory(cursor)}>{loadingHistory ? "Carregando…" : "Carregar mensagens anteriores"}</Button>}
        <ol className="space-y-3" aria-label="Histórico de mensagens">
          {messages.map((message) => {
            const outgoing = message.senderRole === role;
            return (
              <li key={message.id} className={`flex ${outgoing ? "justify-end" : "justify-start"}`}>
                <article className={`min-w-0 max-w-[90%] rounded-2xl border px-3.5 py-2.5 sm:max-w-[80%] ${outgoing
                  ? "rounded-tr-sm border-app-brand/20 bg-app-brand-soft text-app-ink"
                  : "rounded-tl-sm border-app-line bg-app-surface text-app-ink"}`}>
                  <p className="text-xs font-semibold text-app-brand-ink">{outgoing ? "Você" : message.senderRole === "admin" ? "Suporte" : conversation.name}</p>
                  <p className="mt-1 text-sm leading-6 wrap-anywhere whitespace-pre-wrap">{message.text}</p>
                  {message.sentAt && <time dateTime={message.sentAt} className="mt-1 block text-right text-[11px] text-app-ink-muted">{formatDateTimeInTimeZone(message.sentAt)}</time>}
                </article>
              </li>
            );
          })}
        </ol>
      </div>

      <div className="shrink-0 space-y-2 border-t border-app-line p-4 sm:p-5 max-lg:pb-[calc(1rem+env(safe-area-inset-bottom))]">
        {error && <p role="alert" className="text-sm text-app-danger-ink">{error}</p>}
        {active ? (
          <form onSubmit={send} className="flex items-end gap-2">
            <Textarea aria-label="Escreva uma mensagem" placeholder="Escreva uma mensagem…" rows={2} maxLength={4000} value={draft}
              className="min-h-12 min-w-0 resize-none" disabled={pending}
              onChange={(event) => { requestId.current = undefined; setDraft(event.target.value); }}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }} />
            <Button type="submit" size="icon-lg" disabled={pending || !draft.trim()} aria-label="Enviar mensagem">
              <Send aria-hidden="true" />
            </Button>
          </form>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-app-ink-muted" role="status">
              {resolved ? "Chamado resolvido. O histórico da conversa permanece disponível." :
                conversation.expiresAt ? "Chat encerrado após dois minutos sem mensagens." : "A conversa está encerrada."}
            </p>
            {(!resolved || role === "admin") && <Button type="button" variant="outline" disabled={pending} onClick={() => void change("PATCH", { action: "reopen" })}>
              <RotateCcw aria-hidden="true" /> Reabrir conversa
            </Button>}
          </div>
        )}
      </div>
    </AppSurface>
  );
}
