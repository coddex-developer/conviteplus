"use client";
import { ControlButton } from "@/components/ui/controls";
import { useState } from "react";
import { Download, FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ParticipantExportButton({ eventId, status, settings = false }: { eventId: string; status?: string; settings?: boolean }) {
  const [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  async function download() {
    setBusy(true); setMessage("");
    try {
      const response = await fetch(`/api/organizador/eventos/${eventId}/participantes/exportar${status ? `?estado=${encodeURIComponent(status)}` : ""}`);
      if (!response.ok) {
        const body = await response.json().catch(() => ({})) as { message?: string };
        throw new Error(body.message ?? "Não foi possível exportar. Tente novamente.");
      }
      const blob = await response.blob(), url = URL.createObjectURL(blob), link = document.createElement("a");
      link.href = url; link.download = `participantes-${eventId}.csv`; document.body.appendChild(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage(`${response.headers.get("x-export-row-count") ?? "Os"} participantes exportados.`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Não foi possível exportar. Tente novamente."); }
    finally { setBusy(false); }
  }
  return <div className="space-y-1">{settings ? <ControlButton type="button" className="flex min-h-14 w-full min-w-0 items-center gap-3 rounded-xl border border-app-line px-3 py-2 text-left transition hover:bg-app-surface-muted focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60" onClick={() => void download()} disabled={busy} aria-label={busy ? "Preparando CSV…" : "Exportar participantes CSV"}><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><FileSpreadsheet aria-hidden="true" className="size-5"/></span><span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{busy ? "Preparando CSV…" : "Exportar participantes CSV"}</span><span className="mt-0.5 block text-xs text-app-ink-muted">Baixe a lista de convidados e respostas.</span></span><Download aria-hidden="true" className="size-4 shrink-0 text-app-ink-muted"/></ControlButton> : <Button type="button" variant="outline" onClick={() => void download()} disabled={busy}><Download aria-hidden="true" />{busy ? "Preparando CSV…" : "Exportar participantes CSV"}</Button>}{message && <p role="status" className="max-w-lg text-sm text-app-ink-muted">{message}</p>}</div>;
}
