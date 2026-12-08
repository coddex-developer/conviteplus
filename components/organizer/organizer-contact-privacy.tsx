"use client";

import { ControlInput } from "@/components/ui/controls";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export function OrganizerContactPrivacy({ enabled, canEnable, anotherOwner }: { enabled: boolean; canEnable: boolean; anotherOwner: boolean }) {
  const [share, setShare] = useState(enabled);
  const [saving, setSaving] = useState(false);
  const router = useRouter();
  async function save() {
    setSaving(true);
    try {
      const response = await fetch("/api/organizador/conta/privacidade", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sharePhone: share }) });
      const data = await response.json() as { message?: string };
      if (!response.ok) throw new Error(data.message || "Não foi possível salvar.");
      toast.success("Preferência de privacidade salva");
      router.refresh();
    } catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível salvar."); }
    finally { setSaving(false); }
  }
  return <div className="space-y-4">
    <label className="flex items-start gap-3 rounded-app-lg border border-app-line p-4">
      <ControlInput type="checkbox" className="mt-1 size-4 accent-primary" checked={share} disabled={saving || (!canEnable && !enabled) || anotherOwner} onChange={event => setShare(event.target.checked)} />
      <span><strong className="block text-sm">Disponibilizar suporte por WhatsApp nos convites</strong><span className="mt-1 block text-xs text-app-ink-muted">Pessoas com acesso aos convites publicados desta organização poderão abrir uma conversa no WhatsApp com este número. Desative a opção quando desejar.</span></span>
    </label>
    {anotherOwner ? <p className="text-sm text-app-ink-muted">Outro proprietário já disponibilizou um contato nesta organização.</p> : !canEnable && <p className="text-sm text-app-ink-muted">Cadastre um celular válido com DDD nos dados da conta e use uma conta de proprietário para habilitar esta opção.</p>}
    <Button type="button" disabled={saving || share === enabled || anotherOwner} onClick={() => void save()}>{saving ? "Salvando..." : "Salvar preferência"}</Button>
  </div>;
}
