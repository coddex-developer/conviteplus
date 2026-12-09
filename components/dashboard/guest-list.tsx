"use client";
import { ControlButton, ControlInput } from "@/components/ui/controls";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { PageSpinner } from "@/components/ui/page-spinner";
import { EditGuestForm } from "@/components/dashboard/edit-guest-dialog";
import {
  EventDetails,
  ManagedGuest,
  GuestStatus,
} from "@/lib/event-management-types";
import { normalizePhone } from "@/lib/phone";

const PAGE_SIZE = 10;

const labels: Record<GuestStatus, string> = {
  pending: "Pendente",
  confirmed: "Confirmado",
  maybe: "Talvez",
  declined: "Não vai",
};

const badgeStyles: Record<GuestStatus, string> = {
  pending: "bg-app-warning/10 text-app-warning-ink",
  confirmed: "bg-app-success/10 text-app-success-ink",
  maybe: "bg-app-brand/10 text-app-brand-ink",
  declined: "bg-muted text-muted-foreground",
};

const filters: { value: GuestStatus | "all"; label: string }[] = [
  { value: "all", label: "Todos" },
  { value: "pending", label: "Pendentes" },
  { value: "confirmed", label: "Confirmados" },
  { value: "maybe", label: "Talvez" },
  { value: "declined", label: "Não vão" },
];

type Props = {
  guests: ManagedGuest[];
  eventId: string;
  allowCompanions: boolean;
  maxCompanionsPerGuest?: number | null;
  onUpdated: () => void;
  organizer?: boolean;
  headingActions?: ReactNode;
};

type ModalMode = "actions" | "edit" | "contact" | "delete";

function ActionIcon({ kind }: { kind: "edit" | "contact" }) {
  return kind === "edit" ? (
    <svg aria-hidden="true" className="size-5" fill="none" viewBox="0 0 24 24">
      <path
        d="m14 5 5 5M4 20l4.3-.9L19 8.4a2.1 2.1 0 0 0-3-3L5.3 16.1 4 20Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.7"
      />
    </svg>
  ) : (
    <svg aria-hidden="true" className="size-5" fill="none" viewBox="0 0 24 24">
      <path
        d="M20 11.5a7.5 7.5 0 0 1-11.2 6.5L4 19l1-4.2A7.5 7.5 0 1 1 20 11.5Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.7"
      />
      <path
        d="M9 9.3c.4 1.8 1.9 3.3 3.7 3.7l1-1 1.8.8-.2 1.5c-3.8.4-7.5-3.3-7.1-7.1l1.5-.2.8 1.8-1.5.5Z"
        fill="currentColor"
      />
    </svg>
  );
}

function Pagination({
  page,
  totalPages,
  total,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  total: number;
  onPageChange: (page: number) => void;
}) {
  if (totalPages <= 1) return null;

  const firstItem = (page - 1) * PAGE_SIZE + 1;
  const lastItem = Math.min(page * PAGE_SIZE, total);

  return (
    <nav
      aria-label="Paginação da lista de convidados"
      className="flex flex-col gap-3 border-t border-border/70 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6"
    >
      <p className="text-xs text-muted-foreground">
        Exibindo {firstItem}–{lastItem} de {total}
      </p>
      <div className="flex items-center justify-between gap-2 sm:justify-end">
        <Button
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          size="sm"
          variant="outline"
        >
          Anterior
        </Button>
        <span aria-live="polite" className="min-w-20 text-center text-xs text-muted-foreground">
          Página {page} de {totalPages}
        </span>
        <Button
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          size="sm"
          variant="outline"
        >
          Próxima
        </Button>
      </div>
    </nav>
  );
}

export function GuestList({
  guests: initialGuests,
  eventId,
  allowCompanions,
  maxCompanionsPerGuest,
  onUpdated,
  organizer = false,
  headingActions,
}: Props) {
  const router = useRouter();
  const [guests, setGuests] = useState(initialGuests);
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const [filter, setFilter] = useState<GuestStatus | "all">("all");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(initialGuests.length);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [selectedGuest, setSelectedGuest] = useState<ManagedGuest | null>(null);
  const [modalMode, setModalMode] = useState<ModalMode>("actions");

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setLoading(true);
      const searchParams = new URLSearchParams({
        page: String(page),
        status: filter,
      });
      if (query.trim()) searchParams.set("search", query.trim());

      fetch(`${organizer ? `/api/organizador/eventos/${eventId}` : `/api/dashboard/events/${eventId}`}?${searchParams}`, {
        cache: "no-store",
        signal: controller.signal,
      })
        .then(async (response) => {
          const data = (await response.json()) as
            | EventDetails
            | { message?: string };
          if (response.status === 401) {
            router.replace(organizer ? "/entrar" : "/admin/entrar");
            return null;
          }
          if (!response.ok || !("event" in data)) {
            throw new Error(
              !("event" in data) && data.message
                ? data.message
                : "Não foi possível carregar os convidados.",
            );
          }
          return data;
        })
        .then((data) => {
          if (!data || controller.signal.aborted) return;
          setGuests(data.guests);
          setTotal(data.pagination?.total ?? data.stats.total);
          setTotalPages(data.pagination?.totalPages ?? 1);
          if (data.pagination && data.pagination.page !== page) {
            setPage(data.pagination.page);
          }
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          toast.error("Não foi possível carregar os convidados", {
            description:
              error instanceof Error ? error.message : "Tente novamente.",
          });
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, query.trim() ? 300 : 0);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [eventId, filter, organizer, page, query, refreshVersion, router]);

  function selectFilter(value: GuestStatus | "all") {
    setFilter(value);
    setPage(1);
  }

  function updateQuery(value: string) {
    setQuery(value);
    setPage(1);
  }

  function openActions(guest: ManagedGuest) {
    setSelectedGuest(guest);
    setModalMode("actions");
  }

  function closeModal(open: boolean) {
    if (!open) setSelectedGuest(null);
  }

  function handleGuestUpdated() {
    setSelectedGuest(null);
    setRefreshVersion((version) => version + 1);
    onUpdated();
  }

  async function deleteGuest() {
    if (!selectedGuest) return;
    try {
      const response = await fetch(
        organizer
          ? `/api/organizador/eventos/${eventId}/convidados?convidado=${encodeURIComponent(selectedGuest._id)}`
          : `/api/dashboard/events/${eventId}/guests/${selectedGuest._id}`,
        { method: "DELETE" },
      );
      const data = (await response.json()) as { message?: string };
      if (!response.ok) {
        throw new Error(data.message ?? "Não foi possível excluir o convidado.");
      }
      toast.success("Convidado removido");
      setSelectedGuest(null);
      setRefreshVersion((version) => version + 1);
      onUpdated();
    } catch (error) {
      toast.error("Não foi possível excluir o convidado", {
        description:
          error instanceof Error ? error.message : "Tente novamente.",
      });
    }
  }

  const whatsappUrl = selectedGuest?.phone
    ? `https://wa.me/55${normalizePhone(selectedGuest.phone)}`
    : null;
  const emailUrl = selectedGuest?.email
    ? `mailto:${selectedGuest.email}`
    : null;

  return (
    <section className="min-w-0 w-full max-w-full overflow-hidden rounded-2xl border border-border/70 bg-card" data-event-guests>
      <div className="flex min-w-0 flex-col gap-3 border-b border-border/70 p-3 sm:p-5">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-heading text-lg font-semibold sm:text-xl">{organizer ? "Convidados" : "Lista de convidados"}</h2>
            {(!organizer || query.trim() || filter !== "all") && <p className="mt-1 text-sm text-muted-foreground">
              {total} {total === 1 ? "pessoa encontrada" : "pessoas encontradas"}
            </p>}
          </div>
          {headingActions && <div className="flex min-w-0 flex-wrap items-center gap-2">{headingActions}</div>}
          {!organizer && <label className="relative block w-full sm:w-80">
            <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-lg text-muted-foreground">⌕</span>
            <span className="sr-only">Buscar convidado</span>
            <ControlInput className="h-10 w-full rounded-xl border border-border/80 bg-background pl-10 pr-3 text-sm outline-none focus:border-primary" onChange={event => updateQuery(event.target.value)} placeholder="Buscar nome ou telefone..." type="search" value={query}/>
          </label>}
        </div>
        {organizer ? <>
          <div className="flex min-w-0 max-w-full items-center gap-2" data-guest-toolbar>
            <Button type="button" variant="outline" className="min-h-11 shrink-0 gap-1.5 px-2.5 sm:px-3" onClick={()=>setFiltersOpen(true)} aria-haspopup="dialog"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-4" aria-hidden="true"><path d="M3 5h18l-7 8v5l-4 2v-7z"/></svg><span className="text-xs sm:text-sm">Filtros</span>{filter!=="all"&&<span className="size-2 rounded-full bg-primary" aria-label="Filtro ativo"/>}</Button>
            <Button type="button" variant="outline" size="icon" className="size-11 shrink-0" aria-label="Pesquisar convidados" aria-expanded={searchOpen} onClick={()=>{if(searchOpen){updateQuery("");setSearchOpen(false)}else{setSearchOpen(true);requestAnimationFrame(()=>searchRef.current?.focus())}}}><Search aria-hidden="true" className="size-4"/></Button>
            <label className={`relative block min-w-0 overflow-hidden transition-[flex-basis,opacity] duration-300 motion-reduce:transition-none ${searchOpen?"flex-1 basis-full opacity-100":"w-0 basis-0 opacity-0 sm:flex-1 sm:basis-full sm:opacity-100"}`}>
              <span className="sr-only">Buscar convidado</span>
              <ControlInput className="h-11 w-full min-w-0 rounded-xl border border-border/80 bg-background px-3 text-sm outline-none focus:border-primary" ref={searchRef} onChange={event=>{setSearchOpen(true);updateQuery(event.target.value)}} placeholder="Buscar convidado..." type="search" value={query}/>
            </label>
          </div>
          <Dialog open={filtersOpen} onOpenChange={setFiltersOpen}><DialogContent className="max-w-sm"><DialogHeader><DialogTitle>Filtrar convidados</DialogTitle><DialogDescription>Selecione o estado da resposta.</DialogDescription></DialogHeader><div className="grid gap-2">{filters.map(item=><ControlButton key={item.value} type="button" aria-pressed={filter===item.value} className={`min-h-11 rounded-xl border px-3 text-left text-sm font-semibold ${filter===item.value?"border-primary bg-primary/10 text-primary":"border-border bg-card"}`} onClick={()=>{selectFilter(item.value);setFiltersOpen(false)}}>{item.label}</ControlButton>)}</div></DialogContent></Dialog>
        </> : <div aria-label="Filtrar convidados por status" className="flex min-w-0 flex-1 gap-2 overflow-x-auto pb-1">
          {filters.map((item) => (
            <ControlButton
              aria-pressed={filter === item.value}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                filter === item.value
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground hover:text-foreground"
              }`}
              key={item.value}
              onClick={() => selectFilter(item.value)}
              type="button"
            >
              {item.label}
            </ControlButton>
          ))}
        </div>}
      </div>

      {loading ? (
        <PageSpinner mode="section" label="Carregando convidados" />
      ) : guests.length === 0 ? (
        <div className="px-5 py-12 text-center">
          <p className="font-medium">Nenhum convidado nesta lista</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Ajuste o filtro ou adicione um convidado manualmente.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-border/70">
          {guests.map((guest) => (
            <article
              className="flex min-w-0 flex-col gap-2 px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5"
              key={guest._id}
            >
              <div className="flex min-w-0 items-center gap-3">
                {guest.googlePicture ? (
                  <span
                    aria-label={`Foto do perfil de ${guest.googleName || guest.name}`}
                    className="size-10 shrink-0 rounded-full border border-border bg-cover bg-center"
                    role="img"
                    style={{
                      backgroundImage: `url(${JSON.stringify(guest.googlePicture)})`,
                    }}
                  />
                ) : (
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 font-heading text-sm font-semibold text-primary">
                    {guest.name.trim().charAt(0).toLocaleUpperCase("pt-BR")}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{guest.name}</p>
                  {guest.phone ? (
                    <p className="mt-0.5 text-xs text-muted-foreground">{guest.phone}</p>
                  ) : (
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Confirmado na lista anterior
                    </p>
                  )}
                </div>
              </div>
              <div className="flex min-w-0 items-center justify-between gap-2 pl-0 min-[360px]:pl-[52px] sm:pl-0">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  {guest.status === "confirmed" && guest.companionCount > 0 && (
                    <span className="text-xs text-muted-foreground">
                      +{guest.companionCount} acompanhante{guest.companionCount === 1 ? "" : "s"}
                    </span>
                  )}
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${badgeStyles[guest.status]}`}>
                    {labels[guest.status]}
                  </span>
                </div>
                <Button
                  aria-label={`Abrir opções de ${guest.name}`}
                  className="size-9 shrink-0"
                  onClick={() => openActions(guest)}
                  size="icon"
                  variant="ghost"
                >
                  <svg aria-hidden="true" className="size-5" fill="currentColor" viewBox="0 0 24 24">
                    <circle cx="5" cy="12" r="1.7" />
                    <circle cx="12" cy="12" r="1.7" />
                    <circle cx="19" cy="12" r="1.7" />
                  </svg>
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}

      {!loading && (
        <Pagination
          onPageChange={setPage}
          page={page}
          total={total}
          totalPages={totalPages}
        />
      )}

      <Dialog onOpenChange={closeModal} open={selectedGuest !== null}>
        <DialogContent className="max-h-[min(90dvh,48rem)] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">
              Lista de convidados
            </p>
            <DialogTitle className="font-heading text-xl font-semibold sm:text-2xl">
              {modalMode === "edit"
                ? "Editar convidado"
                : modalMode === "contact"
                  ? "Entrar em contato"
                  : modalMode === "delete"
                    ? "Excluir convidado?"
                  : "Opções do convidado"}
            </DialogTitle>
            <DialogDescription>
              {modalMode === "edit"
                ? `Atualize os dados de ${selectedGuest?.name ?? "este convidado"}.`
                : modalMode === "contact"
                  ? `Contato de ${selectedGuest?.name ?? "este convidado"}.`
                  : modalMode === "delete"
                    ? `Esta ação removerá ${selectedGuest?.name ?? "este convidado"} do evento. Não poderá ser desfeita.`
                  : `O que você deseja fazer com ${selectedGuest?.name ?? "este convidado"}?`}
            </DialogDescription>
          </DialogHeader>

          {selectedGuest && modalMode === "actions" && (
            <>
            <section className="flex items-center gap-4 rounded-2xl border border-primary/15 bg-gradient-to-br from-primary/10 via-primary/5 to-background p-4">
              {selectedGuest.googlePicture ? (
                <span
                  aria-label={`Foto do perfil de ${selectedGuest.googleName || selectedGuest.name}`}
                  className="size-16 shrink-0 rounded-full border-2 border-background bg-cover bg-center shadow-md"
                  role="img"
                  style={{
                    backgroundImage: `url(${JSON.stringify(selectedGuest.googlePicture)})`,
                  }}
                />
              ) : (
                <span className="flex size-16 shrink-0 items-center justify-center rounded-full bg-primary/10 font-heading text-xl font-semibold text-primary">
                  {selectedGuest.name.trim().charAt(0).toLocaleUpperCase("pt-BR")}
                </span>
              )}
              <div className="min-w-0">
                <p className="truncate font-heading text-lg font-semibold">
                  {selectedGuest.googleName || selectedGuest.name}
                </p>
                {selectedGuest.email ? (
                  <p className="mt-1 truncate text-sm text-muted-foreground">
                    {selectedGuest.email}
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Perfil do convidado
                  </p>
                )}
              </div>
            </section>
            <div className="grid gap-2">
              <ControlButton
                className="flex min-h-16 w-full items-center gap-4 rounded-xl border border-border/70 p-3 text-left transition hover:border-primary/30 hover:bg-muted/60"
                onClick={() => setModalMode("edit")}
                type="button"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <ActionIcon kind="edit" />
                </span>
                <span>
                  <span className="block text-sm font-semibold">Editar convidado</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    Alterar nome, telefone ou resposta
                  </span>
                </span>
              </ControlButton>
              <ControlButton
                className="flex min-h-16 w-full items-center gap-4 rounded-xl border border-border/70 p-3 text-left transition hover:border-app-success/30 hover:bg-muted/60"
                onClick={() => setModalMode("contact")}
                type="button"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-app-success/10 text-app-success-ink">
                  <ActionIcon kind="contact" />
                </span>
                <span>
                  <span className="block text-sm font-semibold">Entrar em contato</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    Abrir WhatsApp ou enviar e-mail
                  </span>
                </span>
              </ControlButton>
              <ControlButton
                className="flex min-h-16 w-full items-center gap-4 rounded-xl border border-destructive/20 p-3 text-left text-destructive transition hover:border-destructive/40 hover:bg-destructive/5"
                onClick={() => setModalMode("delete")}
                type="button"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-destructive/10">
                  <svg aria-hidden="true" className="size-5" fill="none" viewBox="0 0 24 24">
                    <path
                      d="M4 7h16M10 11v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="1.7"
                    />
                  </svg>
                </span>
                <span>
                  <span className="block text-sm font-semibold">Excluir convidado</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    Remover este registro do evento
                  </span>
                </span>
              </ControlButton>
            </div>
            </>
          )}

          {selectedGuest && modalMode === "edit" && (
            <EditGuestForm
              allowCompanions={allowCompanions}
              maxCompanionsPerGuest={maxCompanionsPerGuest}
              eventId={eventId}
              guest={selectedGuest}
              key={selectedGuest._id}
              onCancel={() => setModalMode("actions")}
              onSaved={handleGuestUpdated}
              organizer={organizer}
            />
          )}

          {selectedGuest && modalMode === "contact" && (
            <>
              <div className="rounded-xl border border-border/70 bg-muted/40 p-4">
                <p className="text-sm font-semibold">{selectedGuest.name}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {selectedGuest.phone || "Este registro antigo não possui telefone."}
                </p>
                {selectedGuest.email && (
                  <p className="mt-1 break-all text-sm text-muted-foreground">
                    {selectedGuest.email}
                  </p>
                )}
              </div>
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
                <Button onClick={() => setModalMode("actions")} variant="outline">
                  Voltar
                </Button>
                <div className="flex flex-col gap-2">
                  {whatsappUrl && (
                    <Button
                      render={
                        <a
                          href={whatsappUrl}
                          rel="noopener noreferrer"
                          target="_blank"
                        />
                      }
                      onClick={() => setSelectedGuest(null)}
                    >
                      Abrir WhatsApp
                    </Button>
                  )}
                  {emailUrl && (
                    <Button
                      render={<a href={emailUrl} />}
                      onClick={() => setSelectedGuest(null)}
                      variant="outline"
                    >
                      Enviar e-mail
                    </Button>
                  )}
                </div>
              </div>
            </>
          )}

          {selectedGuest && modalMode === "delete" && (
            <DialogFooter>
              <Button onClick={() => setModalMode("actions")} variant="outline">
                Cancelar
              </Button>
              <Button
                className="bg-destructive text-white hover:bg-destructive/90"
                onClick={() => void deleteGuest()}
              >
                Excluir convidado
              </Button>
            </DialogFooter>
          )}

          {selectedGuest && modalMode === "actions" && (
            <DialogFooter>
              <Button onClick={() => setSelectedGuest(null)} variant="outline">
                Fechar
              </Button>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
