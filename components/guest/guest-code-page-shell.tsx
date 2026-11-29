import { ReactNode } from "react";
import { PublicNavbar } from "@/components/public-navbar";

/**
 * Estrutura visual compartilhada pelas telas de código de verificação
 * (confirmação de presença no convite e acesso do convidado por e-mail).
 */
export function GuestCodePageShell({ children }: { children: ReactNode }) {
  return (
    <main className="app-scope min-h-screen bg-app-canvas px-4 py-6 text-app-ink sm:px-6 sm:py-10">
      <div className="mx-auto w-full max-w-xl">
        <PublicNavbar className="mb-6 border-b border-border/70 pb-4" />
        <div className="cp-enter rounded-[1.75rem] border border-app-line bg-app-surface p-6 shadow-app-md sm:p-8">
          {children}
        </div>
      </div>
    </main>
  );
}

export function GuestCodePageLoading({ label }: { label: string }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4">
      <p className="text-sm text-muted-foreground">{label}</p>
    </main>
  );
}
