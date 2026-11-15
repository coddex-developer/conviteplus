"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { AdminCloudinarySettingsClient } from "@/components/dashboard/admin-cloudinary-settings-client";
import { AdminEmailSettingsClient } from "@/components/dashboard/admin-email-settings-client";
import { AdminEmailTemplatesClient } from "@/components/dashboard/admin-email-templates-client";
import {
  SettingsCategoryIcon,
  type SettingsCategory,
} from "@/components/dashboard/settings-category-icon";

type SettingsData = {
  profile: {
    displayName: string;
    contactEmail: string;
    contactPhone: string;
  };
  integrations: {
    google: {
      enabled: boolean;
      configured: boolean;
      managedInDashboard: boolean;
      clientId: string;
      publicAppUrl: string;
    };
  };
};

type SettingsTab = SettingsCategory;

const initialSettings: SettingsData = {
  profile: { displayName: "", contactEmail: "", contactPhone: "" },
  integrations: {
    google: {
      enabled: false,
      configured: false,
      managedInDashboard: false,
      clientId: "",
      publicAppUrl: "",
    },
  },
};

const inputClass =
  "h-12 w-full rounded-xl border border-border bg-background px-3.5 text-sm outline-none transition placeholder:text-muted-foreground/70 focus:border-primary focus:ring-4 focus:ring-primary/10";

function Field({
  label,
  name,
  onChange,
  placeholder,
  required = false,
  type = "text",
  value,
  autoComplete,
}: {
  label: string;
  name: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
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
        required={required}
        type={type}
        value={value}
      />
    </label>
  );
}

export function AdminSettingsClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [settings, setSettings] = useState(initialSettings);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [googleOAuthEnabled, setGoogleOAuthEnabled] = useState(false);
  const [googleClientId, setGoogleClientId] = useState("");
  const [googleClientSecret, setGoogleClientSecret] = useState("");
  const [googlePublicAppUrl, setGooglePublicAppUrl] = useState("");

  const requestedTab = searchParams.get("tab");
  const activeTab: SettingsTab =
    requestedTab === "notifications" ||
    requestedTab === "email" ||
    requestedTab === "templates" ||
    requestedTab === "oauth" ||
    requestedTab === "cloudinary"
      ? requestedTab
      : "profile";

  function applySettings(value: SettingsData) {
    setSettings(value);
    setDisplayName(value.profile.displayName);
    setContactEmail(value.profile.contactEmail);
    setContactPhone(value.profile.contactPhone);
    setGoogleOAuthEnabled(value.integrations.google.enabled);
    setGoogleClientId(value.integrations.google.clientId);
    setGoogleClientSecret("");
    setGooglePublicAppUrl(
      value.integrations.google.publicAppUrl || window.location.origin,
    );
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

  async function persist(
    payload: object,
    successMessage: string,
    successDescription = "As alterações já estão disponíveis no painel.",
  ) {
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
      toast.success(successMessage, {
        description: successDescription,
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

  async function save(formEvent: FormEvent<HTMLFormElement>, payload: object) {
    formEvent.preventDefault();
    const googleConfigured = Boolean(
      googleClientId.trim() &&
        (googleClientSecret || settings.integrations.google.configured),
    );
    await persist(
      payload,
      "Configurações salvas",
      googleOAuthEnabled && googleConfigured
        ? "O OAuth está ativado. Faça um login de teste na área do convidado para confirmar a configuração no Google."
        : googleConfigured
          ? "As credenciais estão salvas, mas o login com Google continua desativado."
          : "As configurações foram salvas, mas as credenciais ainda estão incompletas.",
    );
  }

  const tabs: { id: SettingsTab; title: string; description: string }[] = [
    { id: "profile", title: "Perfil", description: "Seus dados de contato" },
    {
      id: "notifications",
      title: "Notificações",
      description: "Atividade no dashboard",
    },
    {
      id: "email",
      title: "E-mail",
      description: "Servidor e envio automático",
    },
    {
      id: "templates",
      title: "Modelos",
      description: "Mensagens dos e-mails",
    },
    {
      id: "oauth",
      title: "OAuth",
      description: "Acesso dos convidados com Google",
    },
    {
      id: "cloudinary",
      title: "Cloudinary",
      description: "Imagens dos eventos",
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
            Gerencie seu perfil, os avisos do painel, os e-mails automáticos e a
            autenticação dos convidados.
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
                onClick={() => {
                  router.replace(`/dashboard/settings?tab=${tab.id}`);
                }}
                role="tab"
                type="button"
              >
                <SettingsCategoryIcon category={tab.id} />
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
                  <SettingsCategoryIcon category="notifications" />
                  <p className="text-sm leading-6">
                    As notificações internas estão ativas. Os e-mails automáticos
                    para os convidados são configurados na aba{" "}
                    <span className="font-semibold">E-mail</span>.
                  </p>
                </div>
              </div>
            ) : activeTab === "email" ? (
              <AdminEmailSettingsClient />
            ) : activeTab === "templates" ? (
              <AdminEmailTemplatesClient />
            ) : activeTab === "cloudinary" ? (
              <AdminCloudinarySettingsClient />
            ) : (
              <div className="space-y-7">
                <div>
                  <h2 className="font-heading text-xl font-semibold">Google OAuth 2.0</h2>
                  <p className="mt-1 text-sm leading-6 text-muted-foreground">
                    Permita que convidados entrem ou vinculem suas contas Google
                    sem perder respostas e pedidos já existentes.
                  </p>
                </div>

                {settings.integrations.google.configured ? (
                  <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.04] p-4 sm:p-5">
                    <div className="flex items-center gap-3">
                      <span className="flex size-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-700">
                        <SettingsCategoryIcon category="oauth" />
                      </span>
                      <div>
                        <p className="font-semibold">OAuth configurado</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          As credenciais do Google estão disponíveis para este sistema.
                        </p>
                      </div>
                    </div>
                    {settings.integrations.google.managedInDashboard && (
                      <Button
                        disabled={saving}
                        onClick={() =>
                          void persist(
                            {
                              clearGoogleClientSecret: true,
                              googleOAuthEnabled: false,
                            },
                            "Credenciais Google excluídas",
                            "O formulário de configuração está disponível novamente.",
                          )
                        }
                        type="button"
                        variant="destructive"
                      >
                        Excluir OAuth
                      </Button>
                    )}
                  </div>
                ) : (
                  <form
                    className="space-y-5 rounded-2xl border border-border/70 p-4 sm:p-5"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void persist(
                        {
                          googleClientId,
                          googleClientSecret,
                          publicAppUrl: googlePublicAppUrl,
                          googleOAuthEnabled: false,
                        },
                        "Credenciais Google salvas",
                        "Agora você pode ativar o acesso com Google separadamente.",
                      );
                    }}
                  >
                    <div>
                      <h3 className="font-heading text-lg font-semibold">
                        Adicionar credenciais
                      </h3>
                      <p className="mt-1 text-xs leading-5 text-muted-foreground">
                        O Client Secret é criptografado e nunca é devolvido ao navegador.
                      </p>
                    </div>
                    <Field
                      label="OAuth Client ID"
                      name="googleClientId"
                      onChange={setGoogleClientId}
                      placeholder="...apps.googleusercontent.com"
                      required
                      value={googleClientId}
                    />
                    <Field
                      label="OAuth Client Secret"
                      name="googleClientSecret"
                      onChange={setGoogleClientSecret}
                      placeholder="Informe o Client Secret do Google Cloud"
                      required
                      type="password"
                      value={googleClientSecret}
                    />
                    <Field
                      autoComplete="url"
                      label="URL pública do aplicativo"
                      name="publicAppUrl"
                      onChange={setGooglePublicAppUrl}
                      placeholder="https://seu-dominio.com"
                      required
                      type="url"
                      value={googlePublicAppUrl}
                    />
                    <p className="-mt-3 text-xs leading-5 text-muted-foreground">
                      Preenchida com o domínio atual. Use a URL HTTPS do site em
                      produção, sem caminho adicional.
                    </p>
                    <div className="flex justify-end border-t border-border/70 pt-4">
                      <Button disabled={saving} type="submit">
                        {saving ? "Salvando..." : "Salvar credenciais"}
                      </Button>
                    </div>
                  </form>
                )}

                {settings.integrations.google.configured && (
                  <form
                    className="space-y-5 rounded-2xl border border-border/70 p-4 sm:p-5"
                    onSubmit={(event) =>
                      void save(event, { publicAppUrl: googlePublicAppUrl })
                    }
                  >
                    <div>
                      <h3 className="font-heading text-lg font-semibold">
                        URL pública do aplicativo
                      </h3>
                      <p className="mt-1 text-xs leading-5 text-muted-foreground">
                        Essa URL é usada pelo servidor para montar o callback do
                        Google. Ela é preenchida automaticamente com o domínio
                        atual e salva junto às configurações.
                      </p>
                    </div>
                    <Field
                      autoComplete="url"
                      label="URL pública"
                      name="publicAppUrl"
                      onChange={setGooglePublicAppUrl}
                      placeholder="https://seu-dominio.com"
                      required
                      type="url"
                      value={googlePublicAppUrl}
                    />
                    <div className="flex justify-end border-t border-border/70 pt-4">
                      <Button disabled={saving} type="submit">
                        {saving ? "Salvando..." : "Salvar URL pública"}
                      </Button>
                    </div>
                  </form>
                )}

                <form
                  className="space-y-5"
                  onSubmit={(event) =>
                    void save(event, {
                      googleOAuthEnabled,
                      publicAppUrl: googlePublicAppUrl,
                    })
                  }
                >
                  <label
                    className={`flex items-start gap-3 rounded-2xl border border-border/70 p-4 ${
                      settings.integrations.google.configured
                        ? "cursor-pointer bg-muted/30"
                        : "cursor-not-allowed bg-muted/20 opacity-70"
                    }`}
                  >
                    <input
                      checked={googleOAuthEnabled}
                      className="mt-1 size-4 accent-primary"
                      disabled={!settings.integrations.google.configured || saving}
                      onChange={(event) =>
                        setGoogleOAuthEnabled(event.target.checked)
                      }
                      type="checkbox"
                    />
                    <span>
                      <span className="block text-sm font-semibold">
                        Ativar cadastro e acesso com Google
                      </span>
                      <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                        O botão de Google e o aviso para vincular uma conta só
                        aparecem quando esta opção está ativa e configurada.
                        Desativada, o convidado entra somente com telefone, sem
                        verificação de titularidade do número.
                      </span>
                    </span>
                  </label>

                  {!settings.integrations.google.configured && (
                    <p className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-sm text-amber-900">
                      Adicione as credenciais OAuth antes de ativar esta opção.
                    </p>
                  )}

                  <div className="rounded-2xl border border-border/70 bg-muted/20 p-4">
                    <p className="text-sm font-semibold">URI de redirecionamento autorizado</p>
                    <code className="mt-2 block overflow-x-auto text-xs text-muted-foreground">
                      {googlePublicAppUrl
                        ? `${googlePublicAppUrl.replace(/\/+$/, "")}/api/guest/auth/google/callback`
                        : "/api/guest/auth/google/callback"}
                    </code>
                    <p className="mt-2 text-xs leading-5 text-muted-foreground">
                      Cadastre essa URL como URI de redirecionamento autorizada
                      no OAuth Client do Google Cloud.
                    </p>
                  </div>

                  <div className="flex justify-end border-t border-border/70 pt-5">
                    <Button
                      disabled={
                        saving ||
                        !settings.integrations.google.configured ||
                        googleOAuthEnabled === settings.integrations.google.enabled
                      }
                      size="lg"
                      type="submit"
                    >
                      {saving ? "Salvando..." : "Salvar acesso com Google"}
                    </Button>
                  </div>
                </form>
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
