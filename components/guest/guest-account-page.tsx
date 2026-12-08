"use client";

import { ControlInput } from "@/components/ui/controls";
import Link from "next/link";
import RevokeSessions from "@/components/auth/revoke-sessions";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { useGuestSettings } from "@/components/guest/contexts/GuestSettingsContext";
import { GuestProfilePhoto } from "@/components/guest/guest-profile-photo";
import { PageHeader } from "@/components/ui/page-header";

export function GuestAccountPage({ security = false }: { security?: boolean }) {
  const { account, openSettings } = useGuestSettings();
  const router = useRouter();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [deleting, setDeleting] = useState(false);
  async function deleteAccount() {
    if (confirmation !== "EXCLUIR" || deleting) return;
    setDeleting(true);
    try {
      const response = await fetch("/api/guest/account", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirmation }) });
      const data = await response.json() as { deleted?: boolean; message?: string };
      if (!response.ok || !data.deleted) throw new Error(data.message || "Não foi possível excluir sua conta.");
      toast.success("Conta excluída definitivamente");
      router.replace("/convidado/entrar");
      router.refresh();
    } catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível excluir sua conta."); }
    finally { setDeleting(false); }
  }
  return (
    <main className="mx-auto max-w-3xl space-y-5 px-4 py-8">
      <PageHeader eyebrow={security ? "Proteção" : "Perfil"} title={security ? "Segurança da conta" : "Minha conta"} description={security ? "Gerencie e-mail e vínculo com o Google." : "Atualize seus dados e preferências de contato."} />
      <section className="rounded-[1.75rem] border border-app-line bg-app-surface p-5 shadow-app-xs">
        {!security && <GuestProfilePhoto />}
        <dl className="grid gap-4 text-sm sm:grid-cols-2">
          {!security && <div><dt className="text-app-ink-muted">Nome</dt><dd>{account.name || "A preencher"}</dd></div>}
          {!security && <div><dt className="text-app-ink-muted">Telefone</dt><dd>{account.phone || "Opcional"}</dd></div>}
          <div><dt className="text-app-ink-muted">E-mail</dt><dd className="break-all">{account.email || "A preencher"}</dd></div>
          {security && <div><dt className="text-app-ink-muted">Verificação</dt><dd>{account.emailVerified ? "Confirmada" : "Pendente"}</dd></div>}
          {security && <div><dt className="text-app-ink-muted">Google</dt><dd>{account.googleLinked ? "Vinculado" : "Sem vínculo"}</dd></div>}
          {!security && <div><dt className="text-app-ink-muted">Notificações por e-mail</dt><dd>{account.emailNotificationsEnabled ? "Ativas" : "Desativadas"}</dd></div>}
        </dl>
        <div className="mt-6 flex flex-wrap gap-2">
          <Button type="button" onClick={openSettings}>{security ? "Gerenciar e-mail" : "Editar configurações"}</Button>
          <Link href={security ? "/convidado/conta" : "/convidado/conta/seguranca"}
            className={buttonVariants({ variant: "outline" })}>{security ? "Voltar à conta" : "Segurança da conta"}</Link>
        </div>
      </section>
      {security && <section className="rounded-app-xl border border-app-line bg-app-surface p-5">
        <h2 className="font-heading text-lg font-semibold">Gerenciamento da conta</h2>
        <p className="mt-2 text-sm text-app-ink-muted">A exclusão definitiva é uma ação permanente e exige uma confirmação separada.</p>
        <Button className="mt-4" type="button" variant="outline" onClick={() => { setConfirmation(""); setDeleteOpen(true); }}>Solicitar exclusão da conta</Button>
      </section>}
      {security&&<RevokeSessions role="guest"/>}
      <Dialog open={deleteOpen} onOpenChange={value => { if (!deleting) { setDeleteOpen(value); setConfirmation(""); } }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Excluir permanentemente sua conta?</DialogTitle><DialogDescription>Sua conta de convidado, respostas e pedidos de participação serão removidos. Suas sessões de convidado serão encerradas. A conta de organizador, se houver, não será afetada.</DialogDescription></DialogHeader>
          <form className="space-y-4" onSubmit={event => { event.preventDefault(); void deleteAccount(); }}>
            <label className="block text-sm font-medium" htmlFor="delete-confirmation">Digite EXCLUIR para confirmar.</label>
            <ControlInput id="delete-confirmation" autoComplete="off" spellCheck={false} value={confirmation} disabled={deleting} onChange={event => setConfirmation(event.target.value)} className="w-full rounded-app-md border border-app-line bg-app-canvas p-3" />
            <Button className="w-full" type="button" variant="outline" disabled={deleting} onClick={() => { setDeleteOpen(false); setConfirmation(""); }}>Manter minha conta</Button>
            <Button className="w-full" type="submit" variant="destructive" disabled={deleting || confirmation !== "EXCLUIR"}>{deleting ? "Excluindo..." : "Excluir definitivamente"}</Button>
          </form>
        </DialogContent>
      </Dialog>
    </main>
  );
}
