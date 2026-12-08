"use client";

import Link from "next/link";
import RevokeSessions from "@/components/auth/revoke-sessions";
import { Button, buttonVariants } from "@/components/ui/button";
import { useGuestSettings } from "@/components/guest/contexts/GuestSettingsContext";
import { GuestProfilePhoto } from "@/components/guest/guest-profile-photo";
import { PersonalDataControls } from "@/components/privacy/personal-data-controls";
import { PageHeader } from "@/components/ui/page-header";

export function GuestAccountPage({ security = false }: { security?: boolean }) {
  const { account, openSettings } = useGuestSettings();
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
      {security && <PersonalDataControls role="guest" />}
      {security&&<RevokeSessions role="guest"/>}
    </main>
  );
}
