"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";

export function OrganizerLoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<{ error: boolean; text: string } | null>(null);

  async function sendCode() {
    setPending(true);
    setFeedback(null);
    try {
      const response = await fetch("/api/organizador/auth/codigo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const result = await response.json() as { message?: string };
      if (!response.ok) throw new Error(result.message ?? "Não foi possível enviar o código.");
      setSent(true);
      setFeedback({ error: false, text: result.message ?? "Confira sua caixa de entrada." });
    } catch (error) {
      setFeedback({ error: true, text: error instanceof Error ? error.message : "Tente novamente." });
    } finally {
      setPending(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!sent) return sendCode();
    setPending(true);
    setFeedback(null);
    try {
      const response = await fetch("/api/organizador/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code }),
      });
      const result = await response.json() as { message?: string };
      if (!response.ok) throw new Error(result.message ?? "Não foi possível entrar.");
      router.replace("/organizador");
      router.refresh();
    } catch (error) {
      setFeedback({ error: true, text: error instanceof Error ? error.message : "Tente novamente." });
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="app-scope grid min-h-dvh place-items-center bg-app-canvas px-4 py-12 text-app-ink">
      <div className="w-full max-w-md space-y-6">
        <Link href="/" aria-label="ConvitePlus, página inicial" className="inline-flex rounded-app-md focus-visible:outline-2 focus-visible:outline-app-ring">
          <Image src="/images/logo.png" alt="ConvitePlus" width={108} height={34} className="h-auto w-27" />
        </Link>
        <section className="space-y-6 rounded-app-2xl border border-app-line bg-app-surface p-6 shadow-app-md sm:p-8">
          <div>
            <h1 className="font-heading text-2xl font-semibold">Acesso do organizador</h1>
            <p className="mt-2 text-sm text-app-ink-muted">
              {sent ? `Confirme o código enviado para ${email}.` : "Use o e-mail cadastrado pela administração."}
            </p>
          </div>
          <form className="space-y-4" onSubmit={submit}>
            {sent ? (
              <Field htmlFor="organizer-code" label="Código de seis dígitos" required>
                <Input id="organizer-code" inputMode="numeric" pattern="[0-9]{6}" autoComplete="one-time-code" required
                  className="h-11" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} />
              </Field>
            ) : (
              <Field htmlFor="organizer-email" label="E-mail" required>
                <Input id="organizer-email" type="email" autoComplete="email" required maxLength={254} className="h-11"
                  value={email} onChange={(event) => setEmail(event.target.value)} />
              </Field>
            )}
            {feedback && (
              <p role={feedback.error ? "alert" : "status"} className={feedback.error ? "text-sm text-app-danger-ink" : "text-sm text-app-ink-muted"}>
                {feedback.text}
              </p>
            )}
            <Button className="h-11 w-full" disabled={pending} type="submit">
              {pending ? "Aguarde…" : sent ? "Confirmar e entrar" : "Receber código"}
            </Button>
            {sent && (
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="ghost" disabled={pending} onClick={() => { setSent(false); setCode(""); setFeedback(null); }}>
                  Trocar e-mail
                </Button>
                <Button type="button" variant="ghost" disabled={pending} onClick={() => void sendCode()}>Reenviar código</Button>
              </div>
            )}
          </form>
        </section>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-app-ink-muted">
          <Link className="underline underline-offset-4" href="/convidado/entrar">Entrar como convidado</Link>
          <Link className="underline underline-offset-4" href="/admin/entrar">Acesso administrativo</Link>
        </div>
      </div>
    </main>
  );
}
