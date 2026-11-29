
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession } from "@/lib/admin-auth";
import { recordAudit } from "@/lib/audit";
import { withDbTransaction } from "@/lib/db-transaction";
import HelpArticleDB from "@/models/HelpArticleDB";

const articleSchema = z.object({
  slug: z.string().trim().max(90).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  title: z.string().trim().min(3).max(120),
  summary: z.string().trim().min(10).max(250),
  category: z.enum(["organizadores", "convidados", "perguntas"]),
  body: z.string().trim().min(10).max(18000),
  state: z.enum(["draft", "published", "archived"]),
}).strict();

export async function PUT(request: NextRequest) {
  try {
    const actor = await getAdminSession(request);
    if (!actor) return NextResponse.json({ message: "Acesso não autorizado." }, { status: 401 });
    const body = articleSchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return NextResponse.json({ message: "Confira os campos do artigo." }, { status: 400 });
    await withDbTransaction(async (session) => {
      const article = await HelpArticleDB.findOneAndUpdate({ slug: body.data.slug }, { $set: body.data },
        { upsert: true, new: true, session, runValidators: true });
      await recordAudit({ actorId: actor.id, role: "admin", resourceId: article._id, action: `help.${article.state}` }, session);
    });
    return NextResponse.json({ saved: true });
  } catch {
    return NextResponse.json({ message: "Não foi possível salvar o artigo." }, { status: 500 });
  }
}
