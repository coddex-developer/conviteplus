import { z } from "zod";
import {richDocumentSchema,richTextToPlain} from "@/lib/rich-text/document";
import { isGoogleMapsUrl } from "@/lib/google-maps";

export const EventSchema = z.object({
  image: z.string().trim().min(1),
  eventName: z.string().trim().min(1),
  dateOfEvent: z.string().trim().min(1),
  timeOfEvent: z.string().trim().min(1),
  addressOfEvent: z.string().trim().min(1),
  city: z.string().trim().min(1),
  state: z.string().trim().min(1),
  locationUrl: z
    .string()
    .trim()
    .max(2048)
    .refine((value) => value === "" || isGoogleMapsUrl(value), {
      message: "Informe uma URL válida do Google Maps",
    })
    .optional()
    .default(""),
  localCoverPending: z.boolean().optional(),
  ticketDescription: z.string().trim().max(10000).optional(),
  ticketDescriptionRich: richDocumentSchema.optional(),
  ticketCategory: z.string().trim().max(80).optional(),
  ticketAgeRating: z.string().trim().max(40).optional(),
  ticketEndsAt: z.iso.datetime().nullable().optional(),
  companionPolicy: z.enum(["family", "anyone", "custom", "none"]).default("anyone"),
  companionNotice: z.string().trim().max(2000).optional().default(""),
  allowCompanions: z.boolean().default(false),
  maxCompanionsPerGuest: z.number().int().min(0).max(100).nullable().default(null),
  allowRsvpChanges: z.boolean().default(true),
  allowOpenList: z.boolean().default(true),
  published: z.boolean().default(true),
  rsvpDeadline: z.iso.datetime().nullable().optional(),
});

export const EventUpdateSchema = EventSchema.partial().strict().refine(
  (values) => Object.keys(values).length > 0,
  { message: "Informe ao menos um campo para atualizar" },
);

export function parseEventUpdate(body: unknown) {
  const parsed = EventUpdateSchema.safeParse(body);
  if (!parsed.success) return parsed;

  // Zod can include a field's default when an optional key was omitted.
  const data = { ...parsed.data };
  for (const key of Object.keys(data) as Array<keyof typeof data>) {
    if (!Object.hasOwn(body as object, key)) delete data[key];
  }
  if(data.ticketDescriptionRich)data.ticketDescription=richTextToPlain(data.ticketDescriptionRich).slice(0,10000);
  if (Object.keys(data).length === 0) {
    return {
      success: false as const,
      error: new z.ZodError([{ code: "custom", path: [], message: "Informe ao menos um campo para atualizar" }]),
    };
  }
  return { success: true as const, data };
}

// Only exact, checked-in nested artwork paths are accepted as local images.
const bundledInvitationArtwork = new Set([
  "/invite-assets/natal.svg",
  "/invite-assets/infantil/princesa-real.svg",
  "/invite-assets/infantil/sereia-encantada.svg",
  "/invite-assets/infantil/jardim-das-fadas.svg",
  "/invite-assets/infantil/unicornio-magico.svg",
  "/invite-assets/infantil/fazendinha-musical.svg",
  "/invite-assets/infantil/galinha-pintadinha-quintal.svg",
  "/invite-assets/infantil/galinha-pintadinha-quintal.webp",
  "/invite-assets/infantil/galinha-pintadinha-bolo.svg",
  "/invite-assets/infantil/galinha-pintadinha-bolo.webp",
  "/invite-assets/colecao/arco-palaciano.svg",
  "/invite-assets/colecao/jardim-botanico.svg",
  "/invite-assets/colecao/colo-de-nuvem.svg",
  "/invite-assets/colecao/janela-do-quarto.svg",
  "/invite-assets/colecao/primeiro-capitulo.svg",
  "/invite-assets/colecao/dois-palpites.svg",
  "/invite-assets/colecao/envelope-surpresa.svg",
  "/invite-assets/colecao/dois-lados-da-historia.svg",
]);

export function validOrganizerImage(value: string) {
  // Exact bundled, first-party illustration; user-uploaded SVGs remain disallowed.
  if (value === "/images/logo.png" || bundledInvitationArtwork.has(value)) return true;
  if (/^\/invite-assets\/[a-z0-9-]+\.(?:jpg|png|webp)$/i.test(value)) return true;
  try {
    const image = new URL(value);
    return image.protocol === "https:" && !image.username && !image.password;
  } catch {
    return false;
  }
}
