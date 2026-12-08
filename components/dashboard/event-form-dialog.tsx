"use client";
import { ControlButton, ControlInput } from "@/components/ui/controls";
import {TimePicker} from "@/components/ui/time-picker";
import { SchedulePicker } from "@/components/ui/schedule-picker";


import { FormEvent, useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { MarkdownTextarea } from "@/components/ui/markdown-textarea";
import { PageSpinner } from "@/components/ui/page-spinner";
import { EventCore, EventDraft } from "@/lib/event-management-types";
import { toast } from "sonner";
import { localDateTimeValue } from "@/lib/event-schedule";
import { parseEventDateTime } from "@/lib/timezone";

type Props = {
  open: boolean;
  event?: EventCore | null;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
};

type ImageSource = "url" | "upload";
type LocationSource = "manual" | "google-maps";

type PlaceSuggestion = {
  placeId: string;
  description: string;
};

const emptyDraft: EventDraft = {
  image: "",
  eventName: "",
  dateOfEvent: "",
  timeOfEvent: "",
  addressOfEvent: "",
  city: "",
  state: "",
  locationUrl: "",
  allowCompanions: false,
  companionPolicy: "anyone",
  companionNotice: "",
  maxCompanionsPerGuest: null,
  rsvpDeadline: null,
  published: true,
};

const inputClass =
  "h-11 w-full rounded-xl border border-input bg-background px-3.5 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10";

function toLocalDateTime(value?: string | null) { return localDateTimeValue(value); }

function toEventDraft(value: EventCore): EventDraft {
  return {
    image: value.image,
    eventName: value.eventName,
    dateOfEvent: value.dateOfEvent,
    timeOfEvent: value.timeOfEvent,
    addressOfEvent: value.addressOfEvent,
    city: value.city,
    state: value.state,
    locationUrl: value.locationUrl ?? "",
    allowCompanions: value.allowCompanions,
    companionPolicy: value.companionPolicy ?? "anyone",
    companionNotice: value.companionNotice ?? "",
    maxCompanionsPerGuest: value.maxCompanionsPerGuest ?? null,
    rsvpDeadline: toLocalDateTime(value.rsvpDeadline),
    published: value.published !== false,
  };
}

export function EventFormDialog({ open, event, onOpenChange, onSaved }: Props) {
  const [form, setForm] = useState<EventDraft>(() =>
    event ? toEventDraft(event) : emptyDraft,
  );
  const [saving, setSaving] = useState(false);
  const [imageUploading, setImageUploading] = useState(false);
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [imageSource, setImageSource] = useState<ImageSource>("url");
  const [locationSource, setLocationSource] =
    useState<LocationSource>("manual");
  const [locationQuery, setLocationQuery] = useState("");
  const [placeSuggestions, setPlaceSuggestions] = useState<PlaceSuggestion[]>(
    [],
  );
  const [searchingPlaces, setSearchingPlaces] = useState(false);
  const [selectedPlace, setSelectedPlace] = useState("");
  const [selectingPlace, setSelectingPlace] = useState(false);

  function update<K extends keyof EventDraft>(key: K, value: EventDraft[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen && saving) return;
    if (!nextOpen) setSelectedImage(null);
    onOpenChange(nextOpen);
  }

  useEffect(() => {
    if (locationSource !== "google-maps" || locationQuery.trim().length < 3) {
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setSearchingPlaces(true);
      fetch("/api/dashboard/locations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "search",
          query: locationQuery.trim(),
        }),
        signal: controller.signal,
      })
        .then(async (response) => {
          const data = (await response.json()) as {
            suggestions?: PlaceSuggestion[];
            message?: string;
          };
          if (!response.ok) {
            throw new Error(data.message ?? "Não foi possível buscar locais.");
          }
          setPlaceSuggestions(data.suggestions ?? []);
        })
        .catch((error: unknown) => {
          if (error instanceof DOMException && error.name === "AbortError") {
            return;
          }
          toast.error("Busca no Google Maps indisponível", {
            description:
              error instanceof Error ? error.message : "Tente novamente.",
          });
          setPlaceSuggestions([]);
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearchingPlaces(false);
        });
    }, 350);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [locationQuery, locationSource]);

  async function selectPlace(place: PlaceSuggestion) {
    setSelectingPlace(true);
    setPlaceSuggestions([]);
    try {
      const response = await fetch("/api/dashboard/locations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "details", placeId: place.placeId }),
      });
      const data = (await response.json()) as {
        address?: string;
        city?: string;
        state?: string;
        message?: string;
      };
      if (!response.ok || !data.address) {
        throw new Error(data.message ?? "Não foi possível carregar o local.");
      }

      setForm((current) => ({
        ...current,
        addressOfEvent: data.address ?? "",
        city: data.city ?? "",
        state: data.state ?? "",
      }));
      setLocationQuery(place.description);
      setSelectedPlace(place.description);
      toast.success("Local selecionado", {
        description: "Endereço, cidade e estado foram preenchidos.",
      });
    } catch (error) {
      toast.error("Não foi possível selecionar o local", {
        description:
          error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setSelectingPlace(false);
    }
  }

  async function uploadImage(file: File) {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      throw new Error("Escolha uma imagem JPG, PNG ou WebP.");
    }
    if (file.size === 0 || file.size > 5 * 1024 * 1024) {
      throw new Error("A imagem deve ter no máximo 5 MB.");
    }

    const signatureResponse = await fetch("/api/dashboard/uploads/image", {
      method: "POST",
      cache: "no-store",
    });
    const signatureData = (await signatureResponse.json()) as {
      cloudName?: string;
      apiKey?: string;
      timestamp?: number;
      folder?: string;
      publicId?: string;
      signature?: string;
      message?: string;
    };
    if (
      !signatureResponse.ok ||
      !signatureData.cloudName ||
      !signatureData.apiKey ||
      !signatureData.timestamp ||
      !signatureData.folder ||
      !signatureData.publicId ||
      !signatureData.signature
    ) {
      throw new Error(
        signatureData.message ?? "Não foi possível preparar o envio.",
      );
    }

    const uploadData = new FormData();
    uploadData.set("file", file);
    uploadData.set("api_key", signatureData.apiKey);
    uploadData.set("timestamp", String(signatureData.timestamp));
    uploadData.set("folder", signatureData.folder);
    uploadData.set("public_id", signatureData.publicId);
    uploadData.set("signature", signatureData.signature);
    const uploadResponse = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(signatureData.cloudName)}/image/upload`,
      { method: "POST", body: uploadData },
    );
    const uploadResult = (await uploadResponse.json()) as {
      secure_url?: string;
      resource_type?: string;
      error?: { message?: string };
    };
    const imageUrl = uploadResult.secure_url;
    if (
      !uploadResponse.ok ||
      uploadResult.resource_type !== "image" ||
      typeof imageUrl !== "string" ||
      !imageUrl.startsWith("https://res.cloudinary.com/")
    ) {
      const cloudinaryError = uploadResult.error?.message;
      if (
        cloudinaryError &&
        /forbidden|missing permissions|actions\s*=\s*\["?create/i.test(
          cloudinaryError,
        )
      ) {
        throw new Error(
          "O Cloudinary bloqueou a criação do upload por falta de permissão. Peça ao administrador da conta para liberar a permissão de upload/criação para esta API Key ou configure uma chave com esse acesso.",
        );
      }
      throw new Error(
        cloudinaryError ?? "O Cloudinary não conseguiu armazenar a imagem.",
      );
    }

    return imageUrl;
  }

  async function submit(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (!form.image && !selectedImage) {
      toast.error("Imagem obrigatória", {
        description:
          imageSource === "url"
            ? "Informe a URL da imagem do evento."
            : "Selecione uma imagem do dispositivo.",
      });
      return;
    }
    setSaving(true);
    setImageUploading(Boolean(selectedImage));
    try {
      const imageUrl = selectedImage
        ? await uploadImage(selectedImage)
        : form.image;
      if (selectedImage) setImageUploading(false);
      const deadline = form.rsvpDeadline ? parseEventDateTime(form.rsvpDeadline.slice(0,10),form.rsvpDeadline.slice(11,16)) : null;
      const eventAt = parseEventDateTime(form.dateOfEvent,form.timeOfEvent);
      if(!eventAt||(form.rsvpDeadline&&(!deadline||deadline>eventAt)))throw new Error("Confira o horário do evento e o prazo de confirmação.");
      const payload = {
        ...form,
        image: imageUrl,
        rsvpDeadline: deadline?.toISOString() ?? null,
      };
      const response = await fetch(
        event ? `/api/event/${event._id}` : "/api/event",
        {
          method: event ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = (await response.json()) as { message?: string };
      if (!response.ok) {
        throw new Error(data.message ?? "Não foi possível salvar o evento.");
      }

      toast.success(event ? "Evento atualizado" : "Evento criado", {
        description: event
          ? "As informações foram salvas."
          : payload.published === false
            ? "Seu evento foi salvo como rascunho e não aparece na página inicial."
            : "Seu evento já está disponível no painel.",
      });
      setSelectedImage(null);
      onOpenChange(false);
      onSaved();
    } catch (error) {
      toast.error("Não foi possível salvar", {
        description:
          error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setSaving(false);
      setImageUploading(false);
    }
  }

  return (
    <Dialog
      onOpenChange={handleOpenChange}
      open={open}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">
            {event ? "Atualizar informações" : "Novo convite"}
          </p>
          <DialogTitle className="font-heading text-2xl font-semibold">
            {event ? "Editar evento" : "Criar evento"}
          </DialogTitle>
          <DialogDescription>
            Preencha os detalhes que seus convidados verão no convite.
          </DialogDescription>
        </DialogHeader>

        <form className="space-y-5" onSubmit={submit}>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-2 text-sm font-medium sm:col-span-2">
              Nome do evento
              <ControlInput
                className={inputClass}
                onChange={(e) => update("eventName", e.target.value)}
                required
                value={form.eventName}
              />
            </label>
            <fieldset className="space-y-3 sm:col-span-2">
              <legend className="text-sm font-semibold">Imagem do evento</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {(
                  [
                    ["url", "Usar URL", "Informar o endereço de uma imagem"],
                    ["upload", "Importar do dispositivo", "Escolher um arquivo de imagem"],
                  ] as const
                ).map(([source, title, description]) => (
                  <label
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition ${
                      imageSource === source
                        ? "border-primary bg-primary/5"
                        : "border-border/70 hover:bg-muted/40"
                    }`}
                    key={source}
                  >
                    <ControlInput
                      checked={imageSource === source}
                      className="mt-1 size-4 accent-primary"
                      disabled={imageUploading || saving}
                      name="imageSource"
                      onChange={() => {
                        setImageSource(source);
                        setSelectedImage(null);
                        update("image", "");
                      }}
                      type="radio"
                      value={source}
                    />
                    <span>
                      <span className="block text-sm font-semibold">{title}</span>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        {description}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            {imageSource === "url" ? (
              <label className="space-y-2 text-sm font-medium sm:col-span-2">
                URL da imagem
                <ControlInput
                  className={inputClass}
                  onChange={(e) => update("image", e.target.value)}
                  placeholder="https://..."
                  required
                  type="url"
                  value={form.image}
                />
              </label>
            ) : (
              <label className="space-y-2 text-sm font-medium sm:col-span-2">
                Importar imagem do dispositivo
                <ControlInput
                  accept="image/jpeg,image/png,image/webp"
                  className={`${inputClass} cursor-pointer py-2`}
                  disabled={imageUploading || saving}
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0];
                    event.currentTarget.value = "";
                    if (!file) return;
                    setSelectedImage(null);
                    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
                      toast.error("Formato de imagem inválido", {
                        description: "Escolha uma imagem JPG, PNG ou WebP.",
                      });
                      return;
                    }
                    if (file.size === 0 || file.size > 5 * 1024 * 1024) {
                      toast.error("Tamanho de imagem inválido", {
                        description: "A imagem deve ter no máximo 5 MB.",
                      });
                      return;
                    }
                    setSelectedImage(file);
                    update("image", "");
                  }}
                  required={!form.image && !selectedImage}
                  type="file"
                />
                <span className="block text-xs font-normal text-muted-foreground">
                  JPG, PNG ou WebP, até 5 MB.
                </span>
                {imageUploading ? (
                  <span className="block text-xs text-primary" role="status">
                    Enviando imagem...
                  </span>
                ) : selectedImage ? (
                  <span className="block text-xs text-emerald-700" role="status">
                    Imagem selecionada: {selectedImage.name}
                  </span>
                ) : null}
              </label>
            )}
            <div className="space-y-2 text-sm font-medium"><label htmlFor="dashboard-event-date">Data</label><SchedulePicker id="dashboard-event-date" label="Data do evento" required value={form.dateOfEvent} onChange={value=>update("dateOfEvent",value)} /></div>
            <div className="space-y-2 text-sm font-medium">
              <label htmlFor="dashboard-event-time">Horário</label>
              <TimePicker id="dashboard-event-time" aria-label="Horário"
                className={inputClass}
                onValueChange={value => update("timeOfEvent",value)}
                required
                value={form.timeOfEvent}
              />
            </div>
            <fieldset className="space-y-4 sm:col-span-2">
              <legend className="text-sm font-semibold">Localização</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {(
                  [
                    ["manual", "Preencher manualmente"],
                    ["google-maps", "Selecionar no Google Maps"],
                  ] as const
                ).map(([source, label]) => (
                  <label
                    className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3.5 text-sm font-medium transition ${
                      locationSource === source
                        ? "border-primary bg-primary/5"
                        : "border-border/70 hover:bg-muted/40"
                    }`}
                    key={source}
                  >
                    <ControlInput
                      checked={locationSource === source}
                      className="size-4 accent-primary"
                      name="locationSource"
                      onChange={() => {
                        setLocationSource(source);
                        setPlaceSuggestions([]);
                        setSearchingPlaces(false);
                      }}
                      type="radio"
                      value={source}
                    />
                    {label}
                  </label>
                ))}
              </div>

              {locationSource === "manual" ? (
                <label className="block space-y-2 text-sm font-medium">
                  URL de localização no Google Maps
                  <ControlInput
                    className={inputClass}
                    onChange={(event) =>
                      update("locationUrl", event.target.value)
                    }
                    placeholder="https://www.google.com/maps?q=..."
                    type="url"
                    value={form.locationUrl ?? ""}
                  />
                  <span className="block text-xs font-normal text-muted-foreground">
                    Opcional. Cole o link de compartilhamento do local.
                  </span>
                </label>
              ) : null}

              {locationSource === "google-maps" ? (
                <div className="space-y-2">
                  <label
                    className="block space-y-2 text-sm font-medium"
                    htmlFor="event-place-search"
                  >
                    Buscar endereço ou local
                    <ControlInput
                      autoComplete="off"
                      className={inputClass}
                      id="event-place-search"
                      placeholder="Ex.: Espaço de festas, rua ou endereço"
                      role="combobox"
                      aria-autocomplete="list"
                      aria-controls="event-place-suggestions"
                      aria-expanded={placeSuggestions.length > 0}
                      value={locationQuery}
                      onKeyDown={(keyboardEvent) => {
                        if (keyboardEvent.key === "Escape") {
                          setPlaceSuggestions([]);
                        }
                      }}
                      onChange={(inputEvent) => {
                        setLocationQuery(inputEvent.target.value);
                        setPlaceSuggestions([]);
                        setSearchingPlaces(false);
                        setSelectedPlace("");
                      }}
                    />
                  </label>
                  {searchingPlaces || selectingPlace ? (
                    <PageSpinner mode="section" label={selectingPlace ? "Carregando endereço" : "Buscando locais"} />
                  ) : null}
                  {placeSuggestions.length > 0 ? (
                    <ul
                      id="event-place-suggestions"
                      className="max-h-52 overflow-y-auto rounded-xl border border-border bg-popover p-1 shadow-lg"
                      role="listbox"
                    >
                      {placeSuggestions.map((place) => (
                        <li key={place.placeId}>
                          <ControlButton
                            aria-selected={false}
                            className="w-full rounded-lg px-3 py-2.5 text-left text-sm transition hover:bg-muted"
                            disabled={selectingPlace}
                            onClick={() => void selectPlace(place)}
                            role="option"
                            type="button"
                          >
                            {place.description}
                          </ControlButton>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {selectedPlace ? (
                    <p className="text-xs text-emerald-700" role="status">
                      Local selecionado: {selectedPlace}
                    </p>
                  ) : null}
                  <p className="text-xs text-muted-foreground">
                    Selecione uma sugestão para preencher endereço, cidade e
                    estado. Os campos abaixo continuam editáveis.
                  </p>
                </div>
              ) : null}

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="space-y-2 text-sm font-medium sm:col-span-2">
                  Endereço
                  <ControlInput
                    className={inputClass}
                    onChange={(e) => update("addressOfEvent", e.target.value)}
                    required
                    value={form.addressOfEvent}
                  />
                </label>
                <label className="space-y-2 text-sm font-medium">
                  Cidade
                  <ControlInput
                    className={inputClass}
                    onChange={(e) => update("city", e.target.value)}
                    required
                    value={form.city}
                  />
                </label>
                <label className="space-y-2 text-sm font-medium">
                  Estado
                  <ControlInput
                    className={inputClass}
                    maxLength={2}
                    onChange={(e) => update("state", e.target.value.toUpperCase())}
                    placeholder="SP"
                    required
                    value={form.state}
                  />
                </label>
              </div>
            </fieldset>
            <div className="space-y-2 text-sm font-medium sm:col-span-2"><label htmlFor="dashboard-rsvp">Prazo de confirmação</label><SchedulePicker id="dashboard-rsvp" label="Prazo de confirmação" withTime value={form.rsvpDeadline??""} onChange={value=>update("rsvpDeadline",value)} max={form.dateOfEvent?(form.dateOfEvent+"T"+(form.timeOfEvent||"23:59")):undefined}/></div>
          </div>

          <div className="space-y-4 rounded-xl border border-border/70 bg-muted/30 p-4">
          <label className="flex cursor-pointer items-start gap-3">
            <ControlInput
              checked={form.allowCompanions}
              className="mt-0.5 size-4 accent-primary"
              onChange={(e) => {
                update("allowCompanions", e.target.checked);
                if (!e.target.checked) {
                  update("maxCompanionsPerGuest", null);
                  update("companionPolicy", "anyone");
                  update("companionNotice", "");
                }
              }}
              type="checkbox"
            />
            <span>
              <span className="block text-sm font-semibold">
                Permitir acompanhantes
              </span>
              <span className="mt-1 block text-xs text-muted-foreground">
                Os convidados poderão informar quantas pessoas vão com eles.
              </span>
            </span>
          </label>
          {form.allowCompanions && (
            <>
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">
                  Quem o convidado pode levar?
                </legend>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {(
                    [
                      ["family", "Cônjuge ou filhos"],
                      ["anyone", "Quem quiser"],
                      ["custom", "Aviso personalizado"],
                      ["none", "Sem aviso"],
                    ] as const
                  ).map(([policy, label]) => (
                    <label
                      className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 text-sm transition ${
                        form.companionPolicy === policy
                          ? "border-primary bg-primary/5"
                          : "border-border bg-background hover:border-primary/30"
                      }`}
                      key={policy}
                    >
                      <ControlInput
                        checked={form.companionPolicy === policy}
                        className="size-4 accent-primary"
                        name="companionPolicy"
                        onChange={() => update("companionPolicy", policy)}
                        type="radio"
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </fieldset>
              {form.companionPolicy === "custom" && (
                <MarkdownTextarea
                  id="event-companion-notice"
                  label="Aviso para os convidados"
                  maxLength={2000}
                  onChange={(value) => update("companionNotice", value)}
                  required
                  value={form.companionNotice}
                />
              )}
              <label className="block space-y-2 text-sm font-medium">
                Limite total de pessoas (incluindo o convidado)
                <ControlInput
                  className={inputClass}
                  min={1}
                  max={101}
                  onChange={(inputEvent) =>
                    update(
                      "maxCompanionsPerGuest",
                      inputEvent.target.value === ""
                        ? null
                        : Math.max(0, Number(inputEvent.target.value) - 1),
                    )
                  }
                  placeholder="Sem limite"
                  type="number"
                  value={form.maxCompanionsPerGuest == null ? "" : form.maxCompanionsPerGuest + 1}
                />
                <span className="block text-xs font-normal text-muted-foreground">
                  Deixe vazio para não definir limite. Adultos e crianças compartilham as vagas; o convidado principal já conta como uma pessoa.
                </span>
              </label>
            </>
          )}
          </div>

          <div className="space-y-3 rounded-xl border border-border/70 bg-muted/30 p-4">
            <p className="text-sm font-semibold">Visibilidade do evento</p>
            <label className="flex cursor-pointer items-start gap-3">
              <ControlInput
                checked={form.published}
                className="mt-0.5 size-4 accent-primary"
                onChange={(e) => update("published", e.target.checked)}
                type="checkbox"
              />
              <span>
                <span className="block text-sm font-semibold">
                  Publicar evento
                </span>
                <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                  Quando desativado, o evento fica como rascunho e não aparece na
                  página inicial. O link do convite continua funcionando para
                  você revisar o convite.
                </span>
              </span>
            </label>
          </div>

          <DialogFooter>
            <Button
              disabled={saving}
              onClick={() => handleOpenChange(false)}
              type="button"
              variant="outline"
            >
              Cancelar
            </Button>
            <Button disabled={saving || imageUploading} type="submit">
              {imageUploading
                ? "Enviando imagem..."
                : saving
                ? "Salvando..."
                : event
                  ? "Salvar alterações"
                  : "Criar evento"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
