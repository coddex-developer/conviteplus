"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SettingsCategoryIcon } from "@/components/dashboard/settings-category-icon";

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
      toast.success("Conexão com Cloudinary verificada", {
        description:
          "As credenciais foram salvas com segurança e o Cloudinary respondeu ao teste de conexão.",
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
    <main className="min-h-[calc(100vh-72px)] bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-rose-100/60 via-background to-background">
      <div className="mx-auto w-full max-w-7xl px-4 pb-14 pt-8 sm:px-6 sm:pt-12 lg:px-8">
        <div className="max-w-3xl">
          <p className="mb-2 text-xs font-semibold tracking-[0.2em] text-primary uppercase">
            Painel administrativo
          </p>
          <h1 className="font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
            Configurações
          </h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground sm:text-base">
            Gerencie seu perfil, os avisos do painel e a autenticação dos
            convidados.
          </p>
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-[270px_minmax(0,1fr)] lg:items-start">
          <nav
            aria-label="Categorias de configuração"
            className="flex gap-2 overflow-x-auto rounded-2xl border border-border/70 bg-card/80 p-2 shadow-sm lg:grid lg:gap-1.5 lg:p-3"
          >
            <Link
              className="flex min-w-max flex-1 items-center gap-3 rounded-xl px-3 py-3 text-left text-muted-foreground transition hover:bg-muted hover:text-foreground lg:w-full lg:flex-none"
              href="/dashboard/settings?tab=profile"
            >
              <SettingsCategoryIcon category="profile" />
              <span className="min-w-0">
                <span className="block text-sm font-semibold">Perfil</span>
                <span className="hidden text-xs opacity-75 lg:block">
                  Seus dados de contato
                </span>
              </span>
            </Link>
            <Link
              className="flex min-w-max flex-1 items-center gap-3 rounded-xl px-3 py-3 text-left text-muted-foreground transition hover:bg-muted hover:text-foreground lg:w-full lg:flex-none"
              href="/dashboard/settings?tab=notifications"
            >
              <SettingsCategoryIcon category="notifications" />
              <span className="min-w-0">
                <span className="block text-sm font-semibold">Notificações</span>
                <span className="hidden text-xs opacity-75 lg:block">
                  Atividade no dashboard
                </span>
              </span>
            </Link>
            <Link
              className="flex min-w-max flex-1 items-center gap-3 rounded-xl px-3 py-3 text-left text-muted-foreground transition hover:bg-muted hover:text-foreground lg:w-full lg:flex-none"
              href="/dashboard/settings?tab=oauth"
            >
              <SettingsCategoryIcon category="oauth" />
              <span className="min-w-0">
                <span className="block text-sm font-semibold">OAuth</span>
                <span className="hidden text-xs opacity-75 lg:block">
                  Acesso dos convidados com Google
                </span>
              </span>
            </Link>
            <Link
              aria-current="page"
              className="flex min-w-max flex-1 items-center gap-3 rounded-xl bg-primary/10 px-3 py-3 text-left text-primary lg:w-full lg:flex-none"
              href="/dashboard/settings/cloudinary"
            >
              <SettingsCategoryIcon category="cloudinary" />
              <span className="min-w-0">
                <span className="block text-sm font-semibold">Cloudinary</span>
                <span className="hidden text-xs opacity-75 lg:block">
                  Imagens dos eventos
                </span>
              </span>
            </Link>
          </nav>

          <section
            aria-labelledby="cloudinary-heading"
            className="min-h-[500px] rounded-3xl border border-border/70 bg-card p-5 shadow-sm sm:p-8"
          >
            <div className="mb-7">
              <h2
                className="font-heading text-xl font-semibold"
                id="cloudinary-heading"
              >
                Cloudinary
              </h2>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">
                Configure o armazenamento das imagens dos seus eventos. O API
                Secret é criptografado no servidor e nunca é exibido novamente.
              </p>
            </div>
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
                  {configured ? "Credenciais encontradas" : "Configuração pendente"}
                </span>
              </div>
              <p className="text-sm leading-6 text-muted-foreground">
                Ao salvar, testamos a conexão com o Cloudinary. Depois, envie
                uma imagem no cadastro do evento para confirmar o fluxo completo.
              </p>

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
      </div>
    </main>
  );
}
