import { withApiContract, logApiError } from "@/shared/http/contract";
import { getAdminSession } from "@/lib/admin-auth";
import { NextRequest, NextResponse } from "next/server";
import { uploadEventImage, ImageServiceUnavailableError } from "@/lib/event-image-upload";
import { InvalidImageError } from "@/lib/image-sanitizer";

async function handlePOST(request: NextRequest) {
  const actor = await getAdminSession(request);
  if (!actor) return NextResponse.json({ message: "Acesso não autorizado" }, { status: 401 });
  try {
    const url = await uploadEventImage(request, { type: "admin", id: actor.id }, "cover", 4 * 1024 * 1024);
    return NextResponse.json({ url });
  } catch (error) {
    if (error instanceof InvalidImageError) return NextResponse.json({ message: error.message }, { status: 400 });
    if (error instanceof ImageServiceUnavailableError) return NextResponse.json({ message: error.message }, { status: 503 });
    logApiError("ADMIN_IMAGE_UPLOAD_FAILED");
    return NextResponse.json({ message: "Não foi possível enviar a imagem." }, { status: 503 });
  }
}
export const POST = withApiContract({
  method: "POST", route: "/api/dashboard/uploads/image", kind: "private",
  async authorize(request) { const actor = await getAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "form", maxBytes: 4259840 }, origin: "same-origin",
  rate: { limit: 20, seconds: 60 },
}, handlePOST);
