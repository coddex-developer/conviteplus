"use client";

import Link from "next/link";
import { FormEvent, Suspense, useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import {
  GuestCodePageLoading,
  GuestCodePageShell,
} from "@/components/guest/guest-code-page-shell";
import { EmailCodePanel } from "@/components/guest/email-code-panel";
import { ConfirmationEffect } from "@/components/confirmation-effect";
import { FIREWORKS_DURATION_MS } from "@/lib/fireworks-animation";
import { invitationDesignForClient, type InvitationDesign } from "@/lib/invitation-design";
import {
  clearRsvpDraft,
  readRsvpDraft,
  writeRsvpDraft,
  type RsvpDraft,
} from "@/lib/rsvp-draft";

const RESPONSE_LABELS: Record<RsvpDraft["status"], string> = {
  confirmed: "Vou",
  maybe: "Talvez",
  declined: "Não vou",
};

export default function ConfirmCodePage() {
  return (
    <Suspense
      fallback={<GuestCodePageLoading label="Carregando confirmação..." />}
    >
      <ConfirmCodeContent />
    </Suspense>
  );
}

function ConfirmCodeContent() {
  const { id } = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const backHref = token
    ? `/convite/${id}?token=${encodeURIComponent(token)}`
    : `/convite/${id}`;

  const [ready, setReady] = useState(false);
  const [draft, setDraft] = useState<RsvpDraft | null>(null);
  const [eventName, setEventName] = useState("");
  const [design, setDesign] = useState<InvitationDesign | null>(null);
  const [celebrating, setCelebrating] = useState(false);
  const [code, setCode] = useState("");
  const [expiresAt, setExpiresAt] = useState(0);
  const [resendAt, setResendAt] = useState(0);
  const [remainingResends, setRemainingResends] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    const loadTimer = window.setTimeout(() => {
      const stored = readRsvpDraft(id);
      setDraft(stored);
      if (stored) {
        setExpiresAt(stored.expiresAt);
        setResendAt(stored.resendAt);
        setRemainingResends(stored.remainingResends);
      }
      setReady(true);
    }, 0);

    return () => {
      window.clearTimeout(loadTimer);
    };
  }, [id]);

  useEffect(() => {
    let active = true;
    async function loadEvent() {
      try {
        if (!token) return;
        const response = await fetch(`/api/rsvp/${id}/invitation`, {
          cache: "no-store",
          headers: { "X-Invitation-Token": token },
        });
        if (!response.ok) return;
        const data = (await response.json()) as { eventName?: string; invitationDesign?: unknown };
        if (active && data.eventName) setEventName(data.eventName);
        if (active) setDesign(invitationDesignForClient(data.invitationDesign));
      } catch {
        // O nome do evento é apenas informativo; seguimos sem ele.
      }
    }
    void loadEvent();
    return () => {
      active = false;
    };
  }, [id, token]);

  async function resendCode() {
    if (!draft || resending || resendAt > Date.now()) return;
    setResending(true);
    try {
      const response = await fetch(`/api/rsvp/${id}/code`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: draft.email, invitationToken: token }),
      });
      const data = (await response.json()) as {
        message?: string;
        expiresInSec?: number;
        resendAvailableInSec?: number;
        remainingResends?: number;
        retryAfterSec?: number;
      };
      if (!response.ok) {
        if (typeof data.remainingResends === "number") {
          setRemainingResends(data.remainingResends);
        }
        if (typeof data.retryAfterSec === "number") {
          setResendAt(Date.now() + data.retryAfterSec * 1000);
        }
        throw new Error(data.message ?? "Não foi possível reenviar o código.");
      }

      const requestedAt = Date.now();
      const nextExpiresAt = requestedAt + (data.expiresInSec ?? 600) * 1000;
      const nextResendAt =
        requestedAt + (data.resendAvailableInSec ?? 30) * 1000;
      const nextRemaining =
        data.remainingResends ?? Math.max(0, remainingResends - 1);
      const updated: RsvpDraft = {
        ...draft,
        expiresAt: nextExpiresAt,
        resendAt: nextResendAt,
        remainingResends: nextRemaining,
      };

      setExpiresAt(nextExpiresAt);
      setResendAt(nextResendAt);
      setRemainingResends(nextRemaining);
      setCode("");
      setDraft(updated);
      writeRsvpDraft(id, updated);
      toast.success("Novo código enviado", {
        description: "Confira sua caixa de entrada.",
      });
    } catch (error) {
      toast.error("Não foi possível reenviar o código", {
        description: error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setResending(false);
    }
  }

  async function submitCode(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (!draft || submitting) return;
    if (code.length !== 6) {
      toast.error("Digite o código de 6 dígitos");
      return;
    }
    setSubmitting(true);
    try {
      const response = await fetch(`/api/rsvp/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: draft.name,
          email: draft.email,
          code,
          status: draft.status,
          companionCount: draft.companionCount,
          childCompanionCount: draft.childCompanionCount ?? 0,
          invitationToken: token,
          answers: draft.answers ?? {},
        }),
      });
      const data = (await response.json()) as { message?: string; code?: string; status?: RsvpDraft["status"] };
      if (response.status === 403 && data.code === "account_suspended") { window.location.replace("/conta/suspensa?tipo=guest"); return; }
      if (!response.ok) {
        if (data.message?.toLowerCase().includes("expir")) {
          setExpiresAt(Date.now());
        }
        throw new Error(
          data.message ?? "Não foi possível confirmar sua resposta.",
        );
      }
      clearRsvpDraft(id);
      toast.success("Resposta registrada", {
        description: data.message ?? "Abrindo sua área para acompanhar os eventos.",
      });
      if ((data.status ?? draft.status) === "confirmed" && design && design.effect !== "none") {
        setCelebrating(true);
        window.setTimeout(() => window.location.replace("/convidado"), design.effect === "fireworks" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches ? FIREWORKS_DURATION_MS : 1600);
      } else {
        window.location.replace("/convidado");
      }
    } catch (error) {
      toast.error("Não foi possível confirmar sua resposta", {
        description: error instanceof Error ? error.message : "Tente novamente.",
      });
      setSubmitting(false);
    }
  }

  if (!ready) {
    return <GuestCodePageLoading label="Carregando confirmação..." />;
  }

  if (!token) {
    return (
      <GuestCodePageShell>
        <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">
          Link incompleto
        </p>
        <h1 className="mt-2 font-heading text-2xl font-semibold tracking-tight">
          Não encontramos o link do convite
        </h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Abra novamente o link do convite recebido do organizador para
          confirmar sua presença.
        </p>
        <Link
          className="mt-6 inline-flex h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground"
          href={`/convite/${id}`}
        >
          Ir para o convite
        </Link>
      </GuestCodePageShell>
    );
  }

  if (!draft) {
    return (
      <GuestCodePageShell>
        {celebrating && design && <ConfirmationEffect effect={design.effect} color={design.colors.button} fireworksColor={design.fireworksColor} runKey="accepted" />}
        <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">
          Confirmação por e-mail
        </p>
        <h1 className="mt-2 font-heading text-2xl font-semibold tracking-tight">
          Não encontramos sua resposta
        </h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Sua sessão pode ter expirado. Volte ao convite, escolha sua resposta e
          solicite um novo código de confirmação.
        </p>
        <Link
          className="mt-6 inline-flex h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground"
          href={backHref}
        >
          Voltar para o convite
        </Link>
      </GuestCodePageShell>
    );
  }

  const responseSummary =
    draft.status === "confirmed" && draft.companionCount > 0
      ? `${RESPONSE_LABELS[draft.status]} · ${draft.companionCount} acompanhante(s)`
      : RESPONSE_LABELS[draft.status];

  return (
    <GuestCodePageShell>
      <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">
        Confirmação por e-mail
      </p>
      <h1 className="mt-2 font-heading text-2xl font-semibold tracking-tight">
        Digite o código para confirmar
      </h1>
      {eventName && (
        <p className="mt-1 text-sm text-muted-foreground">{eventName}</p>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-2 text-sm">
        <span className="flex items-center gap-1.5 rounded-full border border-app-success/25 bg-app-success/10 px-3 py-1.5 font-medium text-app-success-ink">
          <ShieldCheck className="size-4" />
          {responseSummary}
        </span>
      </div>

      <p className="mt-5 text-sm leading-6 text-muted-foreground">
        Enviamos um código de 6 dígitos para{" "}
        <span className="font-semibold text-foreground">{draft.email}</span>.
        Sua resposta escolhida já está guardada.
      </p>

      <EmailCodePanel
        code={code}
        codeLabel="Código de confirmação"
        expiresAt={expiresAt}
        expiredLabel="Código expirado"
        onCodeChange={setCode}
        onResend={() => void resendCode()}
        onSubmit={submitCode}
        remainingResends={remainingResends}
        resendAt={resendAt}
        resending={resending}
        submitLabel="Confirmar resposta"
        submitting={submitting}
        submittingLabel="Confirmando..."
      />

      <Link
        className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-muted-foreground transition hover:text-foreground"
        href={backHref}
      >
        <ArrowLeft className="size-4" />
        Voltar para o convite
      </Link>
    </GuestCodePageShell>
  );
}


