"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ControlInput } from "@/components/ui/controls";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type Row = Record<string, unknown>;
export function PersonalDataControls({ role }: { role: "guest" | "organizer" }) {
  const router = useRouter();
  const endpoint = role === "guest" ? "/api/guest/account" : "/api/organizador/conta/privacidade";
  const login = role === "guest" ? "/convidado/entrar" : "/entrar";
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [reauthenticate, setReauthenticate] = useState(false);
  const [status, setStatus] = useState("");
  const [pending, setPending] = useState<{ requestId: string; reasons: string[] } | null>(null);

  async function read(url: string) {
    const response = await fetch(url, { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) {
      if (data.code === "REAUTHENTICATION_REQUIRED") setReauthenticate(true);
      throw new Error(data.message || "Não foi possível exportar seus dados.");
    }
    return data;
  }
  async function exportData() {
    setBusy(true); setStatus("Preparando seus dados…");
    try {
      const manifest = await read(endpoint) as { sections: string[]; schemaVersion: number; note: string };
      const data: Record<string, Row[]> = {};
      let bytes = 0;
      async function pages(section: string, ticket?: string) {
        const rows: Row[] = [], seen = new Set<string>();
        let after: string | null = null;
        do {
          const query = new URLSearchParams({ section, limit: "100", ...(ticket ? { ticket } : {}), ...(after ? { after } : {}) });
          const page = await read(endpoint + "?" + query) as { rows: Row[]; next: string | null };
          bytes += new TextEncoder().encode(JSON.stringify(page.rows)).byteLength;
          if (bytes > 25 * 1024 * 1024) throw new Error("Seus dados ultrapassam o limite de 25 MB deste download. Solicite ao atendimento uma exportação em partes.");
          rows.push(...page.rows); after = page.next;
          if (after && seen.has(after)) throw new Error("A exportação não avançou. Tente novamente.");
          if (after) seen.add(after);
        } while (after);
        return rows;
      }
      for (const section of manifest.sections) data[section] = await pages(section);
      data.messages = [];
      for (const ticket of data.support ?? []) data.messages.push(...await pages("messages", String(ticket._id)));
      const blob = new Blob([JSON.stringify({ schemaVersion: manifest.schemaVersion, role, exportedAt: new Date().toISOString(), note: manifest.note, data }, null, 2)], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob), link = document.createElement("a");
      link.href = url; link.download = "conviteplus-meus-dados.json"; link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus("Exportação concluída. Guarde o arquivo em um local privado.");
    } catch (error) { setStatus(""); toast.error(error instanceof Error ? error.message : "Não foi possível exportar seus dados."); }
    finally { setBusy(false); }
  }
  async function deleteAccount() {
    if (confirmation !== "EXCLUIR") return;
    setBusy(true);
    try {
      const response = await fetch(endpoint, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirmation }) });
      const data = await response.json() as { deleted?: boolean; requestId?: string; reasons?: string[]; code?: string; message?: string };
      if (!response.ok) {
        if (data.code === "REAUTHENTICATION_REQUIRED") setReauthenticate(true);
        throw new Error(data.message || "Não foi possível excluir sua conta.");
      }
      setOpen(false); setConfirmation("");
      if (!data.deleted) {
        setPending({ requestId: data.requestId ?? "", reasons: data.reasons ?? [] });
        setStatus(data.message ?? "Solicitação registrada.");
        return;
      }
      toast.success("Conta excluída"); router.replace(login); router.refresh();
    } catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível excluir sua conta."); }
    finally { setBusy(false); }
  }
  async function signInAgain() {
    setBusy(true);
    try {
      const response = await fetch(role === "guest" ? "/api/guest/auth/session" : "/api/organizador/auth", { method: "DELETE" });
      if (!response.ok) throw new Error("Não foi possível encerrar a sessão atual.");
      const next = role === "guest" ? "/convidado/conta/seguranca" : "/organizador/conta/seguranca";
      router.replace(login + "?next=" + encodeURIComponent(next)); router.refresh();
    } catch (error) { toast.error(error instanceof Error ? error.message : "Tente novamente."); setBusy(false); }
  }
  return <section className="space-y-4 rounded-app-xl border border-app-line bg-app-surface p-5">
    <h2 className="font-heading text-lg font-semibold">Seus dados e sua conta</h2>
    <p className="text-sm text-app-ink-muted">Baixe uma cópia dos seus dados ou solicite a exclusão. Estas ações exigem um acesso confirmado nos últimos 15 minutos.</p>
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" disabled={busy} onClick={() => void exportData()}>Exportar meus dados</Button>
      <Button variant="outline" disabled={busy} onClick={() => { setConfirmation(""); setOpen(true); }}>Solicitar exclusão da conta</Button>
      {reauthenticate ? <Button disabled={busy} onClick={() => void signInAgain()}>Entrar novamente</Button> : null}
    </div>
    {status ? <p role="status" className="text-sm text-app-ink-muted">{status}</p> : null}
    {pending ? <div className="space-y-2 text-sm"><p>Protocolo: {pending.requestId}</p><ul className="list-disc space-y-1 pl-5">{pending.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul><p>Depois de resolver essas operações, confirme a exclusão novamente nesta página.</p></div> : null}
    <Dialog open={open} onOpenChange={value => { if (!busy) setOpen(value); }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>Excluir sua conta?</DialogTitle><DialogDescription>Seus dados de perfil, respostas e acessos deste tipo de conta serão removidos. Registros financeiros e de auditoria necessários são preservados. Ingressos, pagamentos e contratos em andamento serão apresentados para resolução antes da exclusão.</DialogDescription></DialogHeader>
        <form className="space-y-4" onSubmit={event => { event.preventDefault(); void deleteAccount(); }}>
          <label className="block text-sm font-medium" htmlFor="privacy-delete-confirmation">Digite EXCLUIR para confirmar.</label>
          <ControlInput id="privacy-delete-confirmation" className="w-full rounded-app-md border border-app-line bg-app-canvas p-3" autoComplete="off" spellCheck={false} value={confirmation} disabled={busy} onChange={event => setConfirmation(event.target.value)} />
          <Button type="button" variant="outline" className="w-full" disabled={busy} onClick={() => setOpen(false)}>Manter minha conta</Button>
          <Button type="submit" variant="destructive" className="w-full" disabled={busy || confirmation !== "EXCLUIR"}>{busy ? "Processando…" : "Confirmar exclusão"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  </section>;
}
