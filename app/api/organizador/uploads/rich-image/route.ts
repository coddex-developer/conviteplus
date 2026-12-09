import { withApiContract, logApiError } from "@/shared/http/contract";
import { NextRequest, NextResponse } from "next/server";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import { uploadEventImage, ImageServiceUnavailableError } from "@/lib/event-image-upload";
import { InvalidImageError } from "@/lib/image-sanitizer";

async function handlePOST(request: NextRequest) {
  const scope = await getOrganizerScope(request);
  if (!scope) return organizerAuthorizationError();
  try {
    const url = await uploadEventImage(request, { type: "organization", id: String(scope.organizationId) }, "rich-text", 4 * 1024 * 1024);
    return NextResponse.json({ url });
  } catch (error) {
    if (error instanceof InvalidImageError) return NextResponse.json({ message: error.message }, { status: 400 });
    if (error instanceof ImageServiceUnavailableError) return NextResponse.json({ message: error.message }, { status: 503 });
    logApiError("RICH_IMAGE_UPLOAD_FAILED");
    return NextResponse.json({ message: "Não foi possível enviar a imagem." }, { status: 503 });
  }
}
export const POST = withApiContract({
  method: "POST", route: "/api/organizador/uploads/rich-image", kind: "private",
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "form", maxBytes: 4259840 }, origin: "same-origin",
  rate: { limit: 20, seconds: 60 },
}, handlePOST);
