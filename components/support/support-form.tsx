"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/field";
import { supportPath } from "@/lib/support-display";

export function SupportForm({ role }: { role: "organizer" | "guest" }) {
  const router = useRouter();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    setPending(true);
    try {
      const response = await fetch("/api/atendimento", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...data, role }),
      });
      const saved = await response.json();
      if (!response.ok) throw new Error(saved.message);
      setOpen(false);
      toast.success("Chamado aberto");
      router.push(supportPath(role, saved.id));
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Não foi possível abrir o chamado.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(value) => { if (!pending) setOpen(value); }}>
      <DialogTrigger render={<Button size="lg" />}><Plus aria-hidden="true" /> Novo chamado</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Abrir chamado</DialogTitle>
          <DialogDescription>Conte à equipe o que aconteceu para que possamos ajudar.</DialogDescription>
        </DialogHeader>
        {open && <form onSubmit={submit} className="space-y-4">
          <Field label="Assunto" htmlFor={id + "-subject"} required>
            <Input id={id + "-subject"} name="subject" minLength={3} maxLength={120} required disabled={pending} />
          </Field>
          <Field label="Mensagem" htmlFor={id + "-message"} required>
            <Textarea id={id + "-message"} name="message" minLength={10} maxLength={3000} required disabled={pending} />
          </Field>
          <div className="flex justify-end">
            <Button type="submit" size="lg" disabled={pending}>{pending ? "Enviando…" : "Abrir conversa"}</Button>
          </div>
        </form>}
      </DialogContent>
    </Dialog>
  );
}
