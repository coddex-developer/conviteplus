"use client";

// This boundary replaces the root layout, so it imports its own token styles.
import "./globals.css";
import { RouteError } from "@/components/ui/route-error";

export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return <html lang="pt-BR">
    <head><title>Não foi possível abrir a página | ConvitePlus</title></head>
    <body className="app-scope m-0 min-h-dvh bg-app-canvas text-app-ink" style={{ fontFamily: "system-ui, sans-serif" }}>
      <main className="flex min-h-dvh items-center justify-center p-4 sm:p-8">
        <RouteError retry={retry} homeHref="/" homeLabel="Voltar ao início" />
      </main>
    </body>
  </html>;
}
