
"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Field, Input, Select } from "@/components/ui/field";
import { MarkdownTextarea } from "@/components/ui/markdown-textarea";
import { Button } from "@/components/ui/button";
import { helpCategories, type HelpArticle } from "@/lib/help-articles";

export function HelpArticleForm({ article }: { article?: HelpArticle }) {
  const router = useRouter();
  const id = useId();
  const [pending, setPending] = useState(false);
  const [body, setBody] = useState(article?.body ?? "");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setPending(true);
    try {
      const result = await fetch("/api/admin/documentacao", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      if (!result.ok) throw new Error((await result.json()).message);
      if (!article) { form.reset(); setBody(""); }
      toast.success("Artigo salvo");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar o artigo.");
    } finally {
      setPending(false);
    }
  }

  return <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={save}>
    <Field label="Título" htmlFor={id + "-title"} required><Input id={id + "-title"} name="title" defaultValue={article?.title} required maxLength={120} /></Field>
    <Field label="Endereço do artigo" htmlFor={id + "-slug"} required hint="Letras minúsculas, números e hífens.">
      <Input id={id + "-slug"} name="slug" defaultValue={article?.slug} maxLength={90} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" readOnly={Boolean(article)} required />
    </Field>
    <Field label="Categoria" htmlFor={id + "-category"}><Select id={id + "-category"} name="category" defaultValue={article?.category}>
      {Object.entries(helpCategories).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
    </Select></Field>
    <Field label="Estado" htmlFor={id + "-state"}><Select id={id + "-state"} name="state" defaultValue={article?.state ?? "draft"}>
      <option value="draft">Rascunho</option><option value="published">Publicado</option><option value="archived">Arquivado</option>
    </Select></Field>
    <Field label="Resumo" htmlFor={id + "-summary"} required className="sm:col-span-2"><Input id={id + "-summary"} name="summary" defaultValue={article?.summary} required minLength={10} maxLength={250} /></Field>
    <Field label="Conteúdo" htmlFor={id + "-body"} hint="Você pode usar Markdown." required className="sm:col-span-2">
      <MarkdownTextarea id={id + "-body"} label="Conteúdo" hideLabel name="body" value={body} onChange={setBody} required minLength={10} maxLength={18000} rows={8} disabled={pending} />
    </Field>
    <div><Button type="submit" disabled={pending}>{pending ? "Salvando…" : "Salvar artigo"}</Button></div>
  </form>;
}
