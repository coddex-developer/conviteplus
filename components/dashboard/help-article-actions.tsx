"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Archive, Ellipsis, Eye, Pencil, Star } from "lucide-react";
import { toast } from "sonner";
import { HelpArticleForm } from "@/components/dashboard/help-article-form";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { HelpArticle } from "@/lib/help-articles";

export function HelpArticleActions({ article }: { article: HelpArticle }) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const archived = article.state === "archived";

  async function save(change: Pick<HelpArticle, "featured"> | Pick<HelpArticle, "state">) {
    setPending(true);
    try {
      const { slug, title, summary, category, body, state, featured, keywords, sortOrder } = article;
      const response = await fetch("/api/admin/documentacao", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, title, summary, category, body, state, featured, keywords, sortOrder, ...change }),
      });
      if (!response.ok) throw new Error("Não foi possível atualizar o artigo.");
      toast.success("Artigo atualizado");
      setMenuOpen(false);
      setConfirmArchive(false);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível atualizar o artigo.");
    } finally {
      setPending(false);
    }
  }

  const iconClass = "size-11";
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5" aria-label="Ações do artigo">
      {article.state === "published" && (
        <Link href={"/ajuda/" + article.slug} target="_blank" rel="noopener noreferrer"
          aria-label={"Visualizar " + article.title + " (nova aba)"} title="Visualizar"
          className={buttonVariants({ variant: "ghost", size: "icon-lg", className: iconClass })}>
          <Eye aria-hidden="true" />
        </Link>
      )}
      <Dialog>
        <DialogTrigger render={<Button type="button" variant="outline" size="icon-lg" className={iconClass} aria-label={"Editar " + article.title} title="Editar" />}>
          <Pencil aria-hidden="true" />
        </DialogTrigger>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Editar artigo</DialogTitle>
            <DialogDescription className="break-words">{article.title}</DialogDescription>
          </DialogHeader>
          <HelpArticleForm article={article} />
        </DialogContent>
      </Dialog>
      <Dialog open={menuOpen} onOpenChange={open => { if (!pending) { setMenuOpen(open); setConfirmArchive(false); } }}>
        <DialogTrigger render={<Button type="button" variant="ghost" size="icon-lg" className={iconClass} aria-label={"Mais opções de " + article.title} title="Mais opções" />}>
          <Ellipsis aria-hidden="true" />
        </DialogTrigger>
        <DialogContent showCloseButton={!pending}>
          <DialogHeader>
            <DialogTitle>{confirmArchive ? "Arquivar artigo?" : "Opções do artigo"}</DialogTitle>
            <DialogDescription className="break-words">{article.title}</DialogDescription>
          </DialogHeader>
          {confirmArchive ? (
            <>
              <p className="text-sm text-app-ink-muted">O artigo deixará de aparecer na Central de Ajuda. Você poderá restaurá-lo como rascunho.</p>
              <div className="flex flex-wrap justify-end gap-2">
                <Button type="button" variant="outline" disabled={pending} onClick={() => setConfirmArchive(false)}>Cancelar</Button>
                <Button type="button" disabled={pending} onClick={() => void save({ state: "archived" })}>{pending ? "Arquivando…" : "Arquivar"}</Button>
              </div>
            </>
          ) : (
            <div className="grid gap-2">
              <Button type="button" variant="outline" className="min-h-11 justify-start" disabled={pending} onClick={() => void save({ featured: !article.featured })}>
                <Star aria-hidden="true" />{article.featured ? "Remover destaque" : "Destacar artigo"}
              </Button>
              <Button type="button" variant="outline" className="min-h-11 justify-start" disabled={pending} onClick={() => archived ? void save({ state: "draft" }) : setConfirmArchive(true)}>
                <Archive aria-hidden="true" />{archived ? "Restaurar como rascunho" : "Arquivar artigo"}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
