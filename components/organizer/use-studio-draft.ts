"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { canRecoverLocalDraft, studioDraftPayload, type StudioLocalMetadata } from "@/lib/studio-draft-client";
import type { StudioDraft, StudioDraftState } from "@/lib/studio-draft-types";

type Status = "loading" | "local" | "saved" | "pending" | "saving" | "error" | "conflict";
type Metadata = Pick<StudioDraftState, "version" | "baseFingerprint" | "invitationVersion" | "updatedAt" | "published">;
type Options = { eventId?: string; draft: StudioDraft; ready: boolean; paused: boolean };
const messageFor = (error: unknown) => error instanceof Error ? error.message : "Não foi possível salvar. Suas alterações continuam neste navegador.";

export function useStudioDraft({ eventId, draft, ready, paused }: Options) {
  const endpoint = eventId ? `/api/organizador/eventos/${eventId}/studio` : "";
  const [status, setStatus] = useState<Status>(eventId ? "loading" : "local");
  const [message, setMessage] = useState("");
  const [metadata, setMetadata] = useState<Metadata | null>(null);
  const [hasChanges, setHasChanges] = useState(false);
  const meta = useRef<Metadata | null>(null);
  const latest = useRef(draft);
  const saved = useRef("");
  const current = useRef("");
  const blocked = useRef(false);
  const pending = useRef<Promise<void> | null>(null);
  const resetting = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => { latest.current = draft; }, [draft]);

  const adopt = useCallback((state: StudioDraftState) => {
    const next = { version: state.version, baseFingerprint: state.baseFingerprint,
      invitationVersion: state.invitationVersion, updatedAt: state.updatedAt, published: state.published };
    meta.current = next; saved.current = JSON.stringify(studioDraftPayload(state.snapshot ?? state.current));
    current.current = JSON.stringify(studioDraftPayload(state.current)); blocked.current = state.conflict;
    setMetadata(next); setStatus(state.conflict ? "conflict" : "saved");
    setMessage(state.conflict ? "O convite mudou depois deste rascunho. Recarregue o conteúdo atual antes de publicar." : "");
    setHasChanges(saved.current !== current.current);
  }, []);

  const initialize = useCallback(async (local: StudioDraft, localMetadata: StudioLocalMetadata | null, useLocal: boolean) => {
    if (!endpoint) return { draft: local, recoveredElsewhere: false };
    try {
      const response = await fetch(endpoint, { cache: "no-store", signal: AbortSignal.timeout(15000) });
      const state = await response.json() as StudioDraftState & { message?: string };
      if (!response.ok || !state.current) throw new Error(state.message ?? "Não foi possível carregar o rascunho salvo. Recarregue a página.");
      adopt(state);
      const recover = useLocal && !state.conflict && canRecoverLocalDraft(localMetadata, state);
      return { draft: recover ? local : state.snapshot ?? state.current, recoveredElsewhere: useLocal && !recover };
    } catch (error) { setStatus("error"); setMessage(messageFor(error)); throw error; }
  }, [adopt, endpoint]);

  const flush = useCallback(async (snapshot?: StudioDraft): Promise<Metadata | null> => {
    if (resetting.current) throw new Error("O rascunho está sendo reiniciado.");
    if (snapshot) latest.current = snapshot;
    if (!endpoint) return null;
    while (pending.current) await pending.current;
    if (resetting.current) throw new Error("O rascunho está sendo reiniciado.");
    if (blocked.current) throw new Error("O rascunho mudou. Confira a versão atual antes de continuar.");
    if (!meta.current) throw new Error("Recarregue a página para conectar o salvamento automático.");
    const operation = (async () => {
    // A second iteration saves edits made while the preceding request was in flight.
    while (JSON.stringify(studioDraftPayload(latest.current)) !== saved.current) {
      const payload = studioDraftPayload(latest.current), serialized = JSON.stringify(payload);
      const expected = meta.current;
      if (!expected) throw new Error("Recarregue a página para conectar o salvamento automático.");
      const request = (async () => {
        setStatus("saving"); setMessage("");
        try {
          const response = await fetch(endpoint, { method: "PUT", headers: { "Content-Type": "application/json" },
            signal: AbortSignal.timeout(15000), body: JSON.stringify({ version: expected.version,
              baseFingerprint: expected.baseFingerprint, snapshot: payload }) });
          const result = await response.json() as Pick<Metadata, "version" | "baseFingerprint" | "updatedAt"> & { message?: string };
          if (!response.ok) {
            if (response.status === 409) blocked.current = true;
            throw new Error(result.message ?? "Não foi possível salvar o rascunho. Tente novamente.");
          }
          const next = { ...expected, version: result.version, baseFingerprint: result.baseFingerprint, updatedAt: result.updatedAt };
          meta.current = next; saved.current = serialized;
          if (mounted.current) { setMetadata(next); setStatus("saved"); setHasChanges(serialized !== current.current); }
        } catch (error) {
          if (mounted.current) { setStatus(blocked.current ? "conflict" : "error"); setMessage(messageFor(error)); }
          throw error;
        }
      })();
      await request;
    }
    })();
    pending.current = operation;
    try { await operation; } finally { if (pending.current === operation) pending.current = null; }
    return meta.current;
  }, [endpoint]);

  useEffect(() => {
    if (!eventId || !ready || paused || !meta.current || blocked.current) return;
    const serialized = JSON.stringify(studioDraftPayload(draft));
    setHasChanges(serialized !== current.current);
    if (serialized === saved.current) return;
    setStatus("pending");
    const timer = window.setTimeout(() => { void flush().catch(() => undefined); }, 1500);
    return () => window.clearTimeout(timer);
  }, [draft, ready, paused, eventId, flush]);

  const restore = useCallback(async () => {
    if (!endpoint) return null;
    // Await a save already sent before reading the CAS version to discard.
    if (pending.current) await pending.current.catch(() => undefined);
    const response = await fetch(endpoint, { cache: "no-store", signal: AbortSignal.timeout(15000) });
    const state = await response.json() as StudioDraftState & { message?: string };
    if (!response.ok || !state.current) throw new Error(state.message ?? "Não foi possível carregar o conteúdo atual.");
    const discarded = await fetch(endpoint, { method: "DELETE", headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(15000), body: JSON.stringify({ version: state.version }) });
    if (!discarded.ok) { const data = await discarded.json(); throw new Error(data.message ?? "O rascunho mudou. Tente novamente."); }
    const refreshed = await fetch(endpoint, { cache: "no-store", signal: AbortSignal.timeout(15000) });
    const latestState = await refreshed.json() as StudioDraftState;
    if (!refreshed.ok || !latestState.current) throw new Error("Recarregue a página para conferir o conteúdo atual.");
    adopt(latestState);
    latest.current = latestState.snapshot ?? latestState.current;
    return latest.current;
  }, [adopt, endpoint]);

  const restart = useCallback(async (makeDraft: (current: StudioDraft | null) => StudioDraft) => {
    if (!endpoint) return { draft: makeDraft(null), metadata: null };
    if (resetting.current) throw new Error("O rascunho já está sendo reiniciado.");
    resetting.current = true;
    try {
      // Serialize with any autosave already sent. Replace the private snapshot
      // in one CAS write; a failed request does not discard the old draft.
      if (pending.current) await pending.current.catch(() => undefined);
      const response = await fetch(endpoint, { cache: "no-store", signal: AbortSignal.timeout(15000) });
      const state = await response.json() as StudioDraftState & { message?: string };
      if (!response.ok || !state.current) throw new Error(state.message ?? "Não foi possível consultar o rascunho.");
      const next = makeDraft(state.current);
      const request = await fetch(endpoint, { method: "PUT", headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(15000), body: JSON.stringify({ version: state.version,
          baseFingerprint: state.currentFingerprint, snapshot: studioDraftPayload(next), rebase: true }) });
      const result = await request.json() as Pick<Metadata, "version" | "baseFingerprint" | "updatedAt"> & { message?: string };
      if (!request.ok) throw new Error(result.message ?? "Não foi possível reiniciar o rascunho.");
      adopt({ ...state, ...result, snapshot: next, conflict: false });
      latest.current = next;
      return { draft: next, metadata: meta.current };
    } finally { resetting.current = false; }
  }, [adopt, endpoint]);

  return { status, message, metadata, hasChanges, initialize, flush, restore, restart };
}
