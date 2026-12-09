"use client";

import { ControlButton, ControlInput } from "@/components/ui/controls";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, History, LayoutTemplate, Send } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { PageSpinner } from "@/components/ui/page-spinner";
import { EventIntervalsDialog, notificationsEndpoint } from "@/components/dashboard/event-intervals-dialog";

type Props = {
  eventId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
  organizer?: boolean;
};

export function EventEmailNotificationsDialog({
  eventId,
  open,
  onOpenChange,
  onSaved,
  organizer = false,
}: Props) {
  const router = useRouter();
  const endpoint = notificationsEndpoint(eventId, organizer);
  const loginPath = organizer ? "/entrar" : "/admin/entrar";
  const eventPath = organizer ? `/organizador/eventos/${eventId}` : `/admin/eventos/${eventId}`;
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [intervalsOpen, setIntervalsOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const loadingTimer = window.setTimeout(() => setLoading(true), 0);
    fetch(endpoint, {
      cache: "no-store",
    })
      .then(async (response) => {
        const data = (await response.json()) as
          | { emailNotificationsEnabled: boolean }
          | { message?: string };
        if (response.status === 401) {
          router.replace(loginPath);
          return null;
        }
        if (!response.ok || !("emailNotificationsEnabled" in data)) {
          throw new Error(
            !("emailNotificationsEnabled" in data) && data.message
              ? data.message
              : "Não foi possível carregar as notificações.",
          );
        }
        return data;
      })
      .then((data) => {
        if (data && active) setNotificationsEnabled(data.emailNotificationsEnabled);
      })
      .catch((error: unknown) => {
        if (!active) return;
        toast.error("Não foi possível carregar as notificações", {
          description:
            error instanceof Error ? error.message : "Feche e abra novamente.",
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      window.clearTimeout(loadingTimer);
    };
  }, [endpoint, loginPath, open, router]);

  async function save() {
    setSaving(true);
    try {
      const response = await fetch(
        endpoint,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            emailNotificationsEnabled: notificationsEnabled,
          }),
        },
      );
      const data = (await response.json()) as { message?: string };
      if (response.status === 401) {
        router.replace(loginPath);
        return;
      }
      if (!response.ok) {
        throw new Error(data.message ?? "Não foi possível salvar.");
      }
      toast.success("Notificações atualizadas");
      onOpenChange(false);
      onSaved();
    } catch (error) {
      toast.error("Não foi possível salvar", {
        description:
          error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Dialog onOpenChange={onOpenChange} open={open}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">
              Comunicação do evento
            </p>
            <DialogTitle className="font-heading text-2xl font-semibold">
              Notificações por e-mail
            </DialogTitle>
            <DialogDescription>
              Controle individualmente os envios automáticos deste evento.
            </DialogDescription>
          </DialogHeader>

          {loading ? (
            <PageSpinner mode="section" label="Carregando notificações" />
          ) : (
            <div className="space-y-5">
              <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-border/70 p-4">
                <ControlInput
                  checked={notificationsEnabled}
                  className="mt-1 size-4 accent-primary"
                  onChange={(event) =>
                    setNotificationsEnabled(event.target.checked)
                  }
                  type="checkbox"
                />
                <span>
                  <span className="block text-sm font-semibold">
                    Ativar notificações automáticas
                  </span>
                  <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                    {notificationsEnabled
                      ? "Os e-mails deste evento serão enviados automaticamente."
                      : "Nenhum e-mail automático será enviado para este evento."}
                  </span>
                </span>
              </label>

              <div className="space-y-3">
                <ControlButton
                  className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-border/70 px-4 text-left transition hover:border-primary/30 hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  onClick={() => setIntervalsOpen(true)}
                  type="button"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <CalendarClock aria-hidden="true" className="size-[18px]" />
                  </span>
                  <span>
                    <span className="block text-sm font-semibold">
                      Intervalos de envio
                    </span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      Lembretes de confirmados e indecisos
                    </span>
                  </span>
                </ControlButton>

                <Link
                  className="flex min-h-14 items-center gap-3 rounded-xl border border-border/70 px-4 text-left transition hover:border-primary/30 hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  href={`${eventPath}/modelos`}
                  onClick={() => onOpenChange(false)}
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <LayoutTemplate aria-hidden="true" className="size-[18px]" />
                  </span>
                  <span>
                    <span className="block text-sm font-semibold">
                      Modelos de notificações
                    </span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      Personalizar as mensagens deste evento
                    </span>
                  </span>
                </Link>

                <Link
                  className="flex min-h-14 items-center gap-3 rounded-xl border border-border/70 px-4 text-left transition hover:border-primary/30 hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  href={`${eventPath}/aviso`}
                  onClick={() => onOpenChange(false)}
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Send aria-hidden="true" className="size-[18px]" />
                  </span>
                  <span>
                    <span className="block text-sm font-semibold">
                      Enviar aviso em massa
                    </span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      Escolher convidados e enviar agora
                    </span>
                  </span>
                </Link>
                {organizer && (
                  <Link
                    className="flex min-h-14 items-center gap-3 rounded-xl border border-border/70 px-4 text-left transition hover:border-primary/30 hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    href={`${eventPath}/emails`}
                    onClick={() => onOpenChange(false)}
                  >
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      <History aria-hidden="true" className="size-[18px]" />
                    </span>
                    <span>
                      <span className="block text-sm font-semibold">Histórico de e-mails</span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">Status de cada envio deste evento</span>
                    </span>
                  </Link>
                )}
              </div>

              <DialogFooter className="pt-2">
                <Button
                  onClick={() => onOpenChange(false)}
                  type="button"
                  variant="outline"
                >
                  Cancelar
                </Button>
                <Button disabled={saving} onClick={() => void save()} type="button">
                  {saving ? "Salvando..." : "Salvar notificações"}
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <EventIntervalsDialog
        eventId={eventId}
        onOpenChange={setIntervalsOpen}
        onSaved={onSaved}
        open={intervalsOpen}
        organizer={organizer}
      />
    </>
  );
}

