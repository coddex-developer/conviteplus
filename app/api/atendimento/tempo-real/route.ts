import { upgradeWebSocket } from "@vercel/functions";
import { NextRequest } from "next/server";
import { z } from "zod";
import { getSupportViewer } from "@/lib/support-auth";
import { supportRoles } from "@/lib/support-display";
import SupportTicketDB from "@/models/SupportTicketDB";

export const maxDuration = 300;

export async function GET(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") {
    return new Response(null, { status: 426 });
  }
  if (!origin || origin !== request.nextUrl.origin) return new Response(null, { status: 403 });
  const role = z.enum(supportRoles).safeParse(request.nextUrl.searchParams.get("role"));
  const viewer = role.success ? await getSupportViewer(request, role.data) : null;
  if (!viewer) return new Response(null, { status: 401 });

  try {
    return await upgradeWebSocket((socket) => {
      const filter = Object.fromEntries(Object.entries(viewer.scope ?? {}).map(([key, value]) => [`fullDocument.${key}`, value]));
      const changes = SupportTicketDB.watch([
        { $match: { operationType: { $in: ["insert", "update", "replace"] }, ...filter } },
        { $project: { _id: 1 } },
      ], { fullDocument: "updateLookup" });

      const signal = () => {
        if (socket.readyState === 1) socket.send("updated");
      };
      changes.on("change", signal);
      changes.on("error", () => socket.close(1011));
      changes.on("close", () => socket.close(1001));
      const heartbeat = setInterval(() => {
        if (socket.readyState === 1) socket.ping();
      }, 25_000);
      const cleanup = () => {
        clearInterval(heartbeat);
        void changes.close().catch(() => {});
      };
      socket.once("close", cleanup);
      socket.once("error", () => { cleanup(); socket.close(1011); });
    }, { maxPayload: 1_024 });
  } catch {
    return new Response(null, { status: 501 });
  }
}
