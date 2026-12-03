"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { PublicationPaywall } from "@/components/billing/publication-paywall";
import type { EffectivePublicationStatus } from "@/lib/event-publication-status";

/** Publica (com validação de benefício no servidor) ou despublica o convite do organizador. */
export function PublicationToggle({ eventId, status, onChanged }: {
  eventId: string; status: EffectivePublicationStatus; onChanged?: () => void;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [paywallOpen, setPaywallOpen] = useState(false);
  if (status === "archived") return null;

  async function unpublish() {
    if (pending) return;
    setPending(true);
    try {
      const response = await fetch(`/api/organizador/eventos/${eventId}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ published: false }),
      });
      if (response.status === 401) { router.replace("/entrar"); return; }
      const result = await response.json().catch(() => ({})) as { message?: string };
      if (!response.ok) throw new Error(result.message ?? "Não foi possível despublicar.");
      setConfirmOpen(false);
      toast.success("Convite despublicado");
      router.refresh();
      onChanged?.();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível despublicar.");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      {status === "published" ? (
        <Button type="button" variant="outline" className="min-h-12 gap-2 rounded-xl px-3" onClick={() => setConfirmOpen(true)}>
          <EyeOff aria-hidden="true" className="size-4 text-primary" /> Despublicar
        </Button>
      ) : (
        <Button type="button" className="min-h-12 gap-2 rounded-xl px-3" onClick={() => setPaywallOpen(true)}>
          <Eye aria-hidden="true" className="size-4" /> {status === "draft" ? "Publicar" : "Republicar"}
        </Button>
      )}
      <AlertDialog open={confirmOpen} onOpenChange={(open) => { if (!pending) setConfirmOpen(open); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Despublicar este convite?</AlertDialogTitle>
            <AlertDialogDescription>
              O link ficará indisponível e os convidados não poderão responder enquanto o convite estiver despublicado.
              Respostas, presentes reservados e o mesmo link são preservados. Ao republicar, a cobertura atual continua
              valendo enquanto estiver dentro da validade; se ela tiver expirado, será preciso um novo benefício.
              Despublicar não é arquivar nem excluir.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction disabled={pending} onClick={(event) => { event.preventDefault(); void unpublish(); }}>
              {pending ? "Despublicando…" : "Despublicar"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <PublicationPaywall eventId={eventId} open={paywallOpen} onOpenChange={setPaywallOpen} />
    </>
  );
}
