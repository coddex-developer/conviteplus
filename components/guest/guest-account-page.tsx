"use client";

import Link from "next/link";
import RevokeSessions from "@/components/auth/revoke-sessions";
import { Button, buttonVariants } from "@/components/ui/button";
import { useGuestSettings } from "@/components/guest/contexts/GuestSettingsContext";
import { GuestProfilePhoto } from "@/components/guest/guest-profile-photo";
import { PersonalDataControls } from "@/components/privacy/personal-data-controls";
import { PageHeader } from "@/components/ui/page-header";
import { AppPage, AppSurface } from "@/components/ui/app-surfaces";

export function GuestAccountPage({ security = false }: { security?: boolean }) {
  const { account, openSettings } = useGuestSettings();
  return (
    <AppPage className="space-y-5 pt-2 pb-12">
      <PageHeader eyebrow={security ? "Acesso e privacidade" : "Perfil"} title={security ? "Segurança da conta" : "Minha conta"} description={security ? "Confirme seu e-mail, revise o acesso e encerre sessões em outros dispositivos." : "Revise os dados usados nos seus convites. O telefone é opcional."} />
      <AppSurface className="space-y-5 p-5 sm:p-6" aria-labelledby="guest-account-data">
        <h2 id="guest-account-data" className="font-heading text-lg font-semibold">{security ? "Como você entra na conta" : "Dados de contato"}</h2>
        {!security && <GuestProfilePhoto />}
        <dl className="grid gap-4 text-sm sm:grid-cols-2">
          {!security && <div><dt className="text-app-ink-muted">Nome</dt><dd>{account.name || "A preencher"}</dd></div>}
          {!security && <div><dt className="text-app-ink-muted">Telefone</dt><dd>{account.phone || "Opcional"}</dd></div>}
          <div><dt className="text-app-ink-muted">E-mail</dt><dd className="break-all">{account.email || "A preencher"}</dd></div>
          {security && <div><dt className="text-app-ink-muted">Confirmação do e-mail</dt><dd>{account.emailVerified ? "E-mail confirmado" : "Confirmação pendente"}</dd></div>}
          {security && <div><dt className="text-app-ink-muted">Google</dt><dd>{account.googleLinked ? "Vinculado" : "Sem vínculo"}</dd></div>}
          {!security && <div><dt className="text-app-ink-muted">Notificações por e-mail</dt><dd>{account.emailNotificationsEnabled ? "Ativas" : "Desativadas"}</dd></div>}
        </dl>
        <div className="mt-6 flex flex-wrap gap-2">
          <Button type="button" onClick={openSettings}>{security ? "Gerenciar meu e-mail" : "Editar meus dados"}</Button>
          <Link href={security ? "/convidado/conta" : "/convidado/conta/seguranca"}
            className={buttonVariants({ variant: "outline" })}>{security ? "Voltar à conta" : "Segurança da conta"}</Link>
        </div>
      </AppSurface>
      {security&&<RevokeSessions role="guest"/>}
      {security && <PersonalDataControls role="guest" />}
    </AppPage>
  );
}
