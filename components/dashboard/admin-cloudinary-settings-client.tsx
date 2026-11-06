"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

type SettingsData = {
  integrations: {
    cloudinary: {
      configured: boolean;
      cloudName: string;
      apiKey: string;
    };
  };
};

type ApiResponse = {
  message?: string;
  settings?: SettingsData;
};

const inputClass =
  "h-12 w-full rounded-xl border border-border bg-background px-3.5 text-sm outline-none transition placeholder:text-muted-foreground/70 focus:border-primary focus:ring-4 focus:ring-primary/10";

export function AdminCloudinarySettingsClient() {
  const router = useRouter();
  const [cloudName, setCloudName] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [apiSecret, setApiSecret] = useState("");
  const [configured, setConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  function applySettings(value: SettingsData) {
    setCloudName(value.integrations.cloudinary.cloudName);
    setApiKey(value.integrations.cloudinary.apiKey);
    setApiSecret("");
    setConfigured(value.integrations.cloudinary.configured);
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fetch("/api/dashboard/settings", { cache: "no-store" })
        .then(async (response) => {
          const data = (await response.json()) as
            | (SettingsData & { profile: object })
            | { message?: string };
          if (response.status === 401) {
            router.replace("/login");
            return null;
          }
          if (!response.ok || !("integrations" in data)) {
            throw new Error(
              !("integrations" in data) && data.message
                ? data.message
                : "Não foi possível carregar as configurações.",
            );
          }
          return data;
        })
        .then((data) => {
          if (data) applySettings(data);
        })
        .catch((error: unknown) => {
          toast.error("Erro ao carregar Cloudinary", {
            description:
              error instanceof Error ? error.message : "Tente novamente.",
          });
        })
        .finally(() => setLoading(false));
    }, 0);

    return () => window.clearTimeout(timer);
  }, [router]);

  async function save(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    setSaving(true);
    try {
      const response = await fetch("/api/dashboard/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cloudinaryCloudName: cloudName,
          cloudinaryApiKey: apiKey,
          ...(apiSecret ? { cloudinaryApiSecret: apiSecret } : {}),
        }),
      });
      const data = (await response.json()) as ApiResponse;
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      if (!response.ok || !data.settings) {
        throw new Error(data.message ?? "Não foi possível salvar.");
      }
      applySettings(data.settings);
      toast.success("Cloudinary configurado", {
        description: "As credenciais foram salvas com segurança.",
      });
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
    <main className="min-h-[calc(100vh-68px)] bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-rose-100/60 via-background to-background">
      <div className="mx-auto w-full max-w-4xl px-4 pb-14 pt-8 sm:px-6 sm:pt-12 lg:px-8">
        <nav
          aria-label="Abas de configurações"
          className="flex gap-2 overflow-x-auto rounded-2xl border border-border/70 bg-card/80 p-2 shadow-sm"
        >
          <Link
            className="flex min-w-max items-center rounded-xl px-4 py-3 text-sm font-semibold text-muted-foreground transition hover:bg-muted hover:text-foreground"
            href="/dashboard/settings?tab=profile"
          >
            Perfil
          </Link>
          <Link
            className="flex min-w-max items-center rounded-xl px-4 py-3 text-sm font-semibold text-muted-foreground transition hover:bg-muted hover:text-foreground"
            href="/dashboard/settings?tab=notifications"
          >
            Notificações
          </Link>
          <Link
            className="flex min-w-max items-center rounded-xl px-4 py-3 text-sm font-semibold text-muted-foreground transition hover:bg-muted hover:text-foreground"
            href="/dashboard/settings?tab=oauth"
          >
            OAuth
          </Link>
          <Link
            aria-current="page"
            className="flex min-w-max items-center rounded-xl bg-primary/10 px-4 py-3 text-sm font-semibold text-primary"
            href="/dashboard/settings/cloudinary"
          >
            Cloudinary
          </Link>
        </nav>
        <div className="mt-6 max-w-3xl">
          <p className="mb-2 text-xs font-semibold tracking-[0.2em] text-primary uppercase">
            Painel administrativo
          </p>
          <h1 className="font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
            Cloudinary
          </h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground sm:text-base">
            Configure o armazenamento das imagens dos seus eventos. O API
            Secret é criptografado no servidor e nunca é exibido novamente.
          </p>
        </div>

        <section className="mt-8 rounded-3xl border border-border/70 bg-card p-5 shadow-sm sm:p-8">
          {loading ? (
            <p className="py-12 text-center text-sm text-muted-foreground" role="status">
              Carregando configurações...
            </p>
          ) : (
            <form className="space-y-6" onSubmit={(event) => void save(event)}>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/70 p-4 sm:p-5">
                <div>
                  <h2 className="font-heading text-lg font-semibold">
                    Armazenamento de imagens
                  </h2>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    São aceitos JPG, PNG e WebP de até 5 MB.
                  </p>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    configured
                      ? "bg-emerald-500/10 text-emerald-800"
                      : "bg-amber-500/10 text-amber-800"
                  }`}
                >
                  {configured ? "Cloudinary configurado" : "Configuração pendente"}
                </span>
              </div>

              <label className="block space-y-2">
                <span className="text-sm font-semibold">Cloud name</span>
                <input
                  autoComplete="off"
                  className={inputClass}
                  onChange={(event) => setCloudName(event.target.value)}
                  placeholder="Nome da nuvem Cloudinary"
                  required
                  value={cloudName}
                />
              </label>
              <label className="block space-y-2">
                <span className="text-sm font-semibold">API Key</span>
                <input
                  autoComplete="off"
                  className={inputClass}
                  onChange={(event) => setApiKey(event.target.value)}
                  placeholder="API Key da sua conta"
                  required
                  value={apiKey}
                />
              </label>
              <label className="block space-y-2">
                <span className="text-sm font-semibold">API Secret</span>
                <input
                  autoComplete="new-password"
                  className={inputClass}
                  onChange={(event) => setApiSecret(event.target.value)}
                  placeholder={
                    configured
                      ? "Já configurado — informe apenas para substituir"
                      : "Informe o API Secret do Cloudinary"
                  }
                  required={!configured}
                  type="password"
                  value={apiSecret}
                />
              </label>

              <div className="flex justify-end border-t border-border/70 pt-5">
                <Button disabled={saving} size="lg" type="submit">
                  {saving ? "Salvando..." : "Salvar Cloudinary"}
                </Button>
              </div>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}
