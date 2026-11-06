"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

type SettingsData = {
  profile: {
    displayName: string;
    contactEmail: string;
    contactPhone: string;
  };
  integrations: {
    google: { enabled: boolean; configured: boolean; clientId: string };
    cloudinary: {
      configured: boolean;
      cloudName: string;
      apiKey: string;
    };
  };
};

type SettingsTab = "profile" | "notifications" | "integrations";

const initialSettings: SettingsData = {
  profile: { displayName: "", contactEmail: "", contactPhone: "" },
  integrations: {
    google: { enabled: false, configured: false, clientId: "" },
    cloudinary: { configured: false, cloudName: "", apiKey: "" },
  },
};

const inputClass =
  "h-12 w-full rounded-xl border border-border bg-background px-3.5 text-sm outline-none transition placeholder:text-muted-foreground/70 focus:border-primary focus:ring-4 focus:ring-primary/10";

function SettingsIcon({ kind }: { kind: SettingsTab }) {
  const paths = {
    profile: (
      <>
        <circle cx="12" cy="8" r="3.5" />
        <path d="M5 20a7 7 0 0 1 14 0" />
      </>
    ),
    notifications: (
      <>
        <path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
        <path d="M10 21h4" />
      </>
    ),
    integrations: (
      <>
        <path d="M8 3v4M16 3v4M7 5h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3Z" />
        <path d="M8 12h8M8 16h5" />
      </>
    ),
  };

  return (
    <svg
      aria-hidden="true"
      className="size-5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.7"
      viewBox="0 0 24 24"
    >
      {paths[kind]}
    </svg>
  );
}

function Field({
  label,
  name,
  onChange,
  placeholder,
  type = "text",
  value,
  autoComplete,
}: {
  label: string;
  name: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
  value: string;
  autoComplete?: string;
}) {
  return (
    <label className="block space-y-2">
      <span className="text-sm font-semibold">{label}</span>
      <input
        autoComplete={autoComplete}
        className={inputClass}
        name={name}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        type={type}
        value={value}
      />
    </label>
  );
}

export function AdminSettingsClient() {
  const router = useRouter();
  const [settings, setSettings] = useState(initialSettings);
  const [activeTab, setActiveTab] = useState<SettingsTab>("profile");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [googleOAuthEnabled, setGoogleOAuthEnabled] = useState(false);
  const [googleClientId, setGoogleClientId] = useState("");
  const [googleClientSecret, setGoogleClientSecret] = useState("");
  const [clearGoogleClientSecret, setClearGoogleClientSecret] = useState(false);
  const [cloudinaryCloudName, setCloudinaryCloudName] = useState("");
  const [cloudinaryApiKey, setCloudinaryApiKey] = useState("");
  const [cloudinaryApiSecret, setCloudinaryApiSecret] = useState("");
  const [clearCloudinaryApiSecret, setClearCloudinaryApiSecret] =
    useState(false);

  function applySettings(value: SettingsData) {
    setSettings(value);
    setDisplayName(value.profile.displayName);
    setContactEmail(value.profile.contactEmail);
    setContactPhone(value.profile.contactPhone);
    setGoogleOAuthEnabled(value.integrations.google.enabled);
    setGoogleClientId(value.integrations.google.clientId);
    setGoogleClientSecret("");
    setClearGoogleClientSecret(false);
    setCloudinaryCloudName(value.integrations.cloudinary.cloudName);
    setCloudinaryApiKey(value.integrations.cloudinary.apiKey);
    setCloudinaryApiSecret("");
    setClearCloudinaryApiSecret(false);
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fetch("/api/dashboard/settings", { cache: "no-store" })
        .then(async (response) => {
          const data = (await response.json()) as
            | SettingsData
            | { message?: string };
          if (response.status === 401) {
            router.replace("/login");
            return null;
          }
          if (!response.ok || !("profile" in data)) {
            throw new Error(
              !("profile" in data) && data.message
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
          toast.error("Erro ao carregar configurações", {
            description:
              error instanceof Error ? error.message : "Tente novamente.",
          });
        })
        .finally(() => setLoading(false));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [router]);

  async function save(formEvent: FormEvent<HTMLFormElement>, payload: object) {
    formEvent.preventDefault();
    setSaving(true);
    try {
      const response = await fetch("/api/dashboard/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await response.json()) as {
        message?: string;
        settings?: SettingsData;
      };
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      if (!response.ok || !data.settings) {
        throw new Error(data.message ?? "Não foi possível salvar.");
      }
      applySettings(data.settings);
      toast.success("Configurações salvas", {
        description: "As alterações já estão disponíveis no painel.",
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

  const tabs: { id: SettingsTab; title: string; description: string }[] = [
    { id: "profile", title: "Perfil", description: "Seus dados de contato" },
    {
      id: "notifications",
      title: "Notificações",
      description: "Atividade no dashboard",
    },
    {
      id: "integrations",
      title: "Integrações",
      description: "Google e Cloudinary",
    },
  ];

  return (
    <main className="min-h-[calc(100vh-68px)] bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-rose-100/60 via-background to-background">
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
            role="tablist"
          >
            {tabs.map((tab) => (
              <button
                aria-controls={`settings-panel-${tab.id}`}
                aria-selected={activeTab === tab.id}
                className={`flex min-w-max flex-1 items-center gap-3 rounded-xl px-3 py-3 text-left transition lg:w-full lg:flex-none ${
                  activeTab === tab.id
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
                id={`settings-tab-${tab.id}`}
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                role="tab"
                type="button"
              >
                <SettingsIcon kind={tab.id} />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{tab.title}</span>
                  <span className="hidden text-xs opacity-75 lg:block">
                    {tab.description}
                  </span>
                </span>
              </button>
            ))}
          </nav>

          <section
            aria-labelledby={`settings-tab-${activeTab}`}
            className="min-h-[500px] rounded-3xl border border-border/70 bg-card p-5 shadow-sm sm:p-8"
            id={`settings-panel-${activeTab}`}
            role="tabpanel"
            tabIndex={0}
          >
            {loading ? (
              <p className="py-12 text-center text-sm text-muted-foreground" role="status">
                Carregando configurações...
              </p>
            ) : activeTab === "profile" ? (
              <form
                className="space-y-7"
                onSubmit={(event) =>
                  void save(event, { displayName, contactEmail, contactPhone })
                }
              >
                <div>
                  <h2 className="font-heading text-xl font-semibold">Perfil do administrador</h2>
                  <p className="mt-1 text-sm leading-6 text-muted-foreground">
                    Estes dados ajudam a identificar quem organiza os eventos.
                  </p>
                </div>
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field
                    autoComplete="name"
                    label="Nome"
                    name="displayName"
                    onChange={setDisplayName}
                    placeholder="Como devemos chamar você?"
                    value={displayName}
                  />
                  <Field
                    autoComplete="tel"
                    label="Telefone de contato"
                    name="contactPhone"
                    onChange={setContactPhone}
                    placeholder="(11) 99999-9999"
                    value={contactPhone}
                  />
                  <div className="sm:col-span-2">
                    <Field
                      autoComplete="email"
                      label="E-mail de contato"
                      name="contactEmail"
                      onChange={setContactEmail}
                      placeholder="voce@exemplo.com"
                      type="email"
                      value={contactEmail}
                    />
                  </div>
                </div>
                <div className="flex justify-end border-t border-border/70 pt-5">
                  <Button disabled={saving} size="lg" type="submit">
                    {saving ? "Salvando..." : "Salvar perfil"}
                  </Button>
                </div>
              </form>
            ) : activeTab === "notifications" ? (
              <div>
                <h2 className="font-heading text-xl font-semibold">
                  Notificações do dashboard
                </h2>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">
                  Os novos pedidos de participação são exibidos no sino da barra
                  superior e atualizados automaticamente enquanto o painel está
                  aberto.
                </p>
                <div className="mt-6 flex items-start gap-3 rounded-2xl border border-primary/15 bg-primary/5 p-4">
                  <SettingsIcon kind="notifications" />
                  <p className="text-sm leading-6">
                    As notificações internas estão ativas. O sistema não envia
                    e-mails nem SMS.
                  </p>
                </div>
              </div>
            ) : (
              <form
                className="space-y-7"
                onSubmit={(event) =>
                  void save(event, {
                    googleOAuthEnabled,
                    googleClientId,
                    googleClientSecret,
                    clearGoogleClientSecret,
                    cloudinaryCloudName,
                    cloudinaryApiKey,
                    cloudinaryApiSecret,
                    clearCloudinaryApiSecret,
                  })
                }
              >
                <div>
                  <h2 className="font-heading text-xl font-semibold">Google OAuth 2.0</h2>
                  <p className="mt-1 text-sm leading-6 text-muted-foreground">
                    Permita que convidados entrem ou vinculem suas contas Google
                    sem perder respostas e pedidos já existentes.
                  </p>
                </div>

                <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-border/70 p-4 sm:p-5">
                  <div>
                    <h3 className="font-heading text-lg font-semibold">Autenticação Google</h3>
                    <p className="mt-1 text-xs leading-5 text-muted-foreground">
                      O Client Secret é criptografado no servidor e nunca é
                      devolvido ao navegador.
                    </p>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    settings.integrations.google.configured
                      ? "bg-emerald-500/10 text-emerald-800"
                      : "bg-amber-500/10 text-amber-800"
                  }`}>
                    {settings.integrations.google.configured
                      ? "Credenciais configuradas"
                      : "Configuração pendente"}
                  </span>
                </div>

                <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-border/70 bg-muted/30 p-4">
                  <input
                    checked={googleOAuthEnabled}
                    className="mt-1 size-4 accent-primary"
                    onChange={(event) => setGoogleOAuthEnabled(event.target.checked)}
                    type="checkbox"
                  />
                  <span>
                    <span className="block text-sm font-semibold">
                      Ativar cadastro e acesso com Google
                    </span>
                    <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                      O botão de Google e o aviso para vincular uma conta só
                      aparecem quando esta opção está ativa e configurada.
                    </span>
                  </span>
                </label>

                <div className="grid gap-5">
                  <Field
                    label="OAuth Client ID"
                    name="googleClientId"
                    onChange={setGoogleClientId}
                    placeholder="...apps.googleusercontent.com"
                    value={googleClientId}
                  />
                  <Field
                    label="OAuth Client Secret"
                    name="googleClientSecret"
                    onChange={setGoogleClientSecret}
                    placeholder={
                      settings.integrations.google.configured
                        ? "Já configurado — informe apenas para substituir"
                        : "Informe o Client Secret do Google Cloud"
                    }
                    type="password"
                    value={googleClientSecret}
                  />
                </div>

                <div className="rounded-2xl border border-border/70 bg-muted/20 p-4">
                  <p className="text-sm font-semibold">URI de redirecionamento autorizado</p>
                  <code className="mt-2 block overflow-x-auto text-xs text-muted-foreground">
                    {typeof window === "undefined"
                      ? "/api/guest/auth/google/callback"
                      : `${window.location.origin}/api/guest/auth/google/callback`}
                  </code>
                  <p className="mt-2 text-xs leading-5 text-muted-foreground">
                    Cadastre essa URL no OAuth Client do Google Cloud e defina
                    PUBLIC_APP_URL no servidor com o mesmo domínio.
                  </p>
                </div>

                <label className="flex cursor-pointer items-center gap-3 text-xs text-muted-foreground">
                  <input
                    checked={clearGoogleClientSecret}
                    className="size-4 accent-primary"
                    onChange={(event) => setClearGoogleClientSecret(event.target.checked)}
                    type="checkbox"
                  />
                  Remover Client Secret salvo
                </label>

                <div className="space-y-6 border-t border-border/70 pt-7">
                  <div>
                    <h2 className="font-heading text-xl font-semibold">
                      Cloudinary
                    </h2>
                    <p className="mt-1 text-sm leading-6 text-muted-foreground">
                      Armazene as imagens dos eventos na nuvem. O servidor
                      assina os envios e o API Secret nunca chega ao navegador.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-border/70 p-4 sm:p-5">
                    <div>
                      <h3 className="font-heading text-lg font-semibold">
                        Armazenamento de imagens
                      </h3>
                      <p className="mt-1 text-xs leading-5 text-muted-foreground">
                        Aceita imagens JPG, PNG e WebP de até 5 MB.
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        settings.integrations.cloudinary.configured
                          ? "bg-emerald-500/10 text-emerald-800"
                          : "bg-amber-500/10 text-amber-800"
                      }`}
                    >
                      {settings.integrations.cloudinary.configured
                        ? "Credenciais configuradas"
                        : "Configuração pendente"}
                    </span>
                  </div>

                  <div className="grid gap-5">
                    <Field
                      label="Cloud name"
                      name="cloudinaryCloudName"
                      onChange={setCloudinaryCloudName}
                      placeholder="Nome da nuvem Cloudinary"
                      value={cloudinaryCloudName}
                    />
                    <Field
                      label="API Key"
                      name="cloudinaryApiKey"
                      onChange={setCloudinaryApiKey}
                      placeholder="API Key da sua conta"
                      value={cloudinaryApiKey}
                    />
                    <Field
                      label="API Secret"
                      name="cloudinaryApiSecret"
                      onChange={setCloudinaryApiSecret}
                      placeholder={
                        settings.integrations.cloudinary.configured
                          ? "Já configurado — informe apenas para substituir"
                          : "Informe o API Secret do Cloudinary"
                      }
                      type="password"
                      value={cloudinaryApiSecret}
                    />
                  </div>

                  <label className="flex cursor-pointer items-center gap-3 text-xs text-muted-foreground">
                    <input
                      checked={clearCloudinaryApiSecret}
                      className="size-4 accent-primary"
                      onChange={(event) =>
                        setClearCloudinaryApiSecret(event.target.checked)
                      }
                      type="checkbox"
                    />
                    Remover API Secret salvo
                  </label>
                </div>

                <div className="flex justify-end border-t border-border/70 pt-5">
                  <Button disabled={saving} size="lg" type="submit">
                    {saving ? "Salvando..." : "Salvar integração"}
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
