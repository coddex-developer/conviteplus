import { NextRequest, NextResponse } from "next/server";
import { getOrganizerScope } from "@/lib/organizer-auth";
import { beginSellerOAuth } from "@/lib/ticketing/marketplace";
export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== request.nextUrl.origin) return new NextResponse(null, { status: 403 });
  const scope = await getOrganizerScope(request);
  if (!scope) return new NextResponse(null, { status: 401 });
  const url = await beginSellerOAuth(scope);
  if (!url) return new NextResponse(null, { status: 409 });
  return NextResponse.json({ url }, { headers: { "Cache-Control": "no-store" } });
}
