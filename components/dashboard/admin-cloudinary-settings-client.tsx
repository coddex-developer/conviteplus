"use client";

import { ControlInput } from "@/components/ui/controls";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PageSpinner } from "@/components/ui/page-spinner";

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
            router.replace("/admin/entrar");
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
        router.replace("/admin/entrar");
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
    <div>
      <div className="mb-7">
        <h2 className="font-heading text-xl font-semibold" id="cloudinary-heading">
          Cloudinary
        </h2>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Configure o armazenamento das imagens dos seus eventos. O API Secret é
          criptografado no servidor e nunca é exibido novamente.
        </p>
      </div>
          {loading ? (
            <PageSpinner mode="section" label="Carregando configurações do Cloudinary" />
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
                      ? "bg-app-success/10 text-app-success-ink"
                      : "bg-app-warning/10 text-app-warning-ink"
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
                <ControlInput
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
                <ControlInput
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
                <ControlInput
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
    </div>
  );
}
