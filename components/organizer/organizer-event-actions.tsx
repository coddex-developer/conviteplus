"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Archive, ExternalLink, Link2, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { copyTextToClipboard } from "@/lib/clipboard";
import { PublicationPaywall } from "@/components/billing/publication-paywall";

export function OrganizerEventActions({ id, published, archived }: { id: string; published: boolean; archived: boolean }) {
  const router = useRouter();
  const endpoint = `/api/organizador/eventos/${id}`;
  const [pending, setPending] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [invitation, setInvitation] = useState<string | null>(null);
  const [paywallOpen, setPaywallOpen] = useState(false);

  useEffect(() => {
    if (!published) return;
    let active = true;
    fetch(`/api/organizador/eventos/${id}/convite`, { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json() as { path?: string };
        if (active && response.ok && result.path) setInvitation(new URL(result.path, window.location.origin).href);
      })
      .catch((error) => console.error("Não foi possível preparar o link do convite:", error));
    return () => { active = false; };
  }, [id, published]);

  async function run(action: "publication" | "archive" | "restore" | "invite") {
    setPending(true);
    try {
      const request = action === "publication"
        ? fetch(endpoint, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ published: !published }),
          })
        : action === "archive"
          ? fetch(endpoint, { method: "DELETE" })
          : action === "restore"
            ? fetch(`${endpoint}/restaurar`, { method: "POST" })
            : fetch(`${endpoint}/convite`, { cache: "no-store" });
      const response = await request;
      const result = await response.json() as { message?: string; path?: string; code?: string };
      if (response.status === 401) { router.replace("/entrar"); return; }
      if (!response.ok) {
        if (["plan_limit", "PLAN_REQUIRED", "NO_PUBLICATION_CREDITS", "PLAN_LIMIT_REACHED", "SUBSCRIPTION_EXPIRED",
          "SUBSCRIPTION_PAST_DUE", "GUEST_LIMIT_EXCEEDED", "PUBLICATION_EXPIRED"].includes(result.code ?? "")) {
          setPaywallOpen(true);
        }
        throw new Error(result.message ?? "Não foi possível concluir a ação.");
      }
      setPaywallOpen(false);
      if (action === "invite" && result.path) {
        const url = new URL(result.path, window.location.origin).href;
        setInvitation(url);
        if (await copyTextToClipboard(url)) toast.success("Link copiado");
        else toast.info("Selecione o link exibido para copiá-lo.");
      } else {
        setInvitation(null);
        setArchiveOpen(false);
        toast.success(action === "archive" ? "Evento arquivado" : action === "restore" ? "Evento restaurado como rascunho" : published ? "Evento retirado do catálogo" : "Evento publicado");
        router.refresh();
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível concluir a ação.");
    } finally {
      setPending(false);
    }
  }

  if (archived) {
    return <Button type="button" disabled={pending} onClick={() => void run("restore")}><RotateCcw /> Restaurar como rascunho</Button>;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {published ? (
          <Button type="button" disabled={pending} onClick={() => void run("publication")}>Pausar publicação</Button>
        ) : (
          <Button type="button" disabled={pending} onClick={() => setPaywallOpen(true)}>Publicar evento</Button>
        )}
        {published && <>
          <Button type="button" variant="outline" disabled={pending} onClick={() => void run("invite")}><Link2 /> Copiar link do convite</Button>
          {invitation && <a className="inline-flex min-h-11 items-center gap-2 rounded-full border border-app-line px-4 text-sm font-semibold" href={invitation} target="_blank" rel="noopener noreferrer"><ExternalLink />Abrir convite</a>}
        </>}
        <AlertDialog open={archiveOpen} onOpenChange={setArchiveOpen}>
          <AlertDialogTrigger render={<Button type="button" variant="ghost" disabled={pending} />}>
            <Archive /> Arquivar
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Arquivar este evento?</AlertDialogTitle>
              <AlertDialogDescription>O catálogo e o link de convite ficam indisponíveis. A lista e as respostas são preservadas.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={pending}>Cancelar</AlertDialogCancel>
              <AlertDialogAction disabled={pending} onClick={(event) => { event.preventDefault(); void run("archive"); }}>
                {pending ? "Arquivando…" : "Arquivar evento"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
      {invitation && (
        <input readOnly aria-label="Link do convite gerado" className="w-full rounded-app-md border border-app-line bg-app-surface px-3 py-2 text-sm"
          value={invitation} onFocus={(event) => event.currentTarget.select()} />
      )}
      <PublicationPaywall eventId={id} open={paywallOpen} onOpenChange={setPaywallOpen} />
    </div>
  );
}
