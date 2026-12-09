import { withApiContract, logApiError } from "@/shared/http/contract";
import { getAdminSession } from "@/lib/admin-auth";
import { adminAuthorizationError } from "@/lib/admin-auth";
import { NextRequest, NextResponse } from "next/server";
import * as z from "zod";

const LocationSearchSchema = z
  .object({
    action: z.literal("search"),
    query: z.string().trim().min(3).max(150),
  })
  .strict();

const LocationDetailsSchema = z
  .object({
    action: z.literal("details"),
    placeId: z.string().trim().min(1).max(300),
  })
  .strict();

const LocationRequestSchema = z.discriminatedUnion("action", [
  LocationSearchSchema,
  LocationDetailsSchema,
]);

type GooglePlaceSuggestion = {
  placePrediction?: {
    placeId?: string;
    text?: { text?: string };
  };
};

type GooglePlaceDetails = {
  formattedAddress?: string;
  addressComponents?: Array<{
    longText: string;
    shortText: string;
    types: string[];
  }>;
};

function getAddressComponent(
  components: GooglePlaceDetails["addressComponents"],
  type: string,
) {
  return components?.find((component) => component.types.includes(type));
}

async function handlePOST(request: NextRequest) {
  const authorizationError = await adminAuthorizationError(request);
  if (authorizationError) return authorizationError;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { message: "Corpo JSON inválido" },
      { status: 400 },
    );
  }

  const result = LocationRequestSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json(
      { message: "Informe uma busca ou um local válido" },
      { status: 400 },
    );
  }

  const apiKey = process.env.GOOGLE_MAPS_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      {
        message:
          "A busca no Google Maps não está configurada. Defina GOOGLE_MAPS_API_KEY ou preencha a localização manualmente.",
      },
      { status: 503 },
    );
  }

  try {
    if (result.data.action === "search") {
      const response = await fetch(
        "https://places.googleapis.com/v1/places:autocomplete",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": apiKey,
          },
          body: JSON.stringify({
            input: result.data.query,
            languageCode: "pt-BR",
            includedRegionCodes: ["br"],
          }),
          cache: "no-store",
          signal: AbortSignal.timeout(8_000),
        },
      );
      if (!response.ok) {
        logApiError("/api/dashboard/locations");
        return NextResponse.json(
          { message: "Não foi possível buscar locais no Google Maps" },
          { status: 502 },
        );
      }

      const data = (await response.json()) as {
        suggestions?: GooglePlaceSuggestion[];
      };
      const suggestions = (data.suggestions ?? []).flatMap((suggestion) => {
        const prediction = suggestion.placePrediction;
        if (!prediction?.placeId || !prediction.text?.text) return [];
        return [
          {
            placeId: prediction.placeId,
            description: prediction.text.text,
          },
        ];
      });

      return NextResponse.json({ suggestions });
    }

    const response = await fetch(
      `https://places.googleapis.com/v1/places/${encodeURIComponent(result.data.placeId)}`,
      {
        headers: {
          "X-Goog-Api-Key": apiKey,
          "X-Goog-FieldMask": "formattedAddress,addressComponents",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(8_000),
      },
    );
    if (!response.ok) {
      logApiError("/api/dashboard/locations");
      return NextResponse.json(
        { message: "Não foi possível carregar o local selecionado" },
        { status: 502 },
      );
    }

    const place = (await response.json()) as GooglePlaceDetails;
    if (!place.formattedAddress) {
      return NextResponse.json(
        { message: "O Google Maps não retornou o endereço desse local" },
        { status: 502 },
      );
    }

    const route = getAddressComponent(place.addressComponents, "route")?.longText;
    const streetNumber = getAddressComponent(
      place.addressComponents,
      "street_number",
    )?.longText;
    const neighborhood =
      getAddressComponent(
        place.addressComponents,
        "sublocality_level_1",
      )?.longText ??
      getAddressComponent(place.addressComponents, "neighborhood")?.longText;
    const city =
      getAddressComponent(place.addressComponents, "locality")?.longText ??
      getAddressComponent(
        place.addressComponents,
        "administrative_area_level_2",
      )?.longText;
    const state = getAddressComponent(
      place.addressComponents,
      "administrative_area_level_1",
    )?.shortText;
    const address = [
      [route, streetNumber].filter(Boolean).join(", "),
      neighborhood,
    ]
      .filter(Boolean)
      .join(" - ");

    return NextResponse.json({
      address: address || place.formattedAddress,
      city: city ?? "",
      state: state ?? "",
    });
  } catch  {
    logApiError("/api/dashboard/locations");
    return NextResponse.json(
      { message: "Não foi possível consultar o Google Maps" },
      { status: 502 },
    );
  }
}

export const POST = withApiContract({
  method: "POST", route: "/api/dashboard/locations", kind: "private",
  async authorize(request) { const actor = await getAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "json", maxBytes: 8192 }, origin: "same-origin",
  rate: { limit: 20, seconds: 60 },
}, handlePOST);
