"use client";
import { useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ParticipantExportButton({ eventId, status }: { eventId: string; status?: string }) {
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
  return <div className="space-y-1"><Button type="button" variant="outline" onClick={() => void download()} disabled={busy}><Download aria-hidden="true" />{busy ? "Preparando CSV…" : "Exportar participantes CSV"}</Button>{message && <p role="status" className="max-w-lg text-sm text-app-ink-muted">{message}</p>}</div>;
}
