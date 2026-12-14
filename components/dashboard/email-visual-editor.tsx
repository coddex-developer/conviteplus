"use client";

import { Node, mergeAttributes, type JSONContent } from "@tiptap/core";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Selection as PMSelection, NodeSelection } from "@tiptap/pm/state";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Bold, Italic, Underline, Strikethrough, List, ListOrdered, Heading2, Plus, Link2, Pencil, Trash2, Undo2, Redo2 } from "lucide-react";
import { EMAIL_VARIABLES } from "@/lib/email-notifications";
import { plainEmailSubject, safeEmailUrl } from "@/lib/email-template-document";
import { Button } from "@/components/ui/button";
import { ControlButton, ControlInput, ControlSelect } from "@/components/ui/controls";

const variableLabel = (name: string) => EMAIL_VARIABLES.find(v => v.name === name)?.description ?? name;

const EmailVariable = Node.create({
  name: "emailVariable",
  inline: true,
  group: "inline",
  atom: true,
  selectable: true,
  addAttributes() { return { name: { default: "nome_convidado" } }; },
  parseHTML() { return [{ tag: "span[data-email-variable]", getAttrs: el => ({ name: (el as HTMLElement).dataset.emailVariable }) }]; },
  renderHTML({ node }) {
    return ["span", { "data-email-variable": node.attrs.name, class: "inline-block rounded-md bg-primary/10 px-1.5 py-0.5 text-sm font-medium text-primary select-none", contenteditable: "false" }, variableLabel(node.attrs.name)];
  },
});

const EmailButton = Node.create({
  name: "emailButton",
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() { return { label: { default: "Acessar meu convite" }, href: { default: "{{link_convite}}" } }; },
  parseHTML() { return [{ tag: "div[data-email-button]", getAttrs: el => ({ label: (el as HTMLElement).dataset.label, href: (el as HTMLElement).dataset.href }) }]; },
  renderHTML({ node, HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-email-button": "", "data-label": node.attrs.label, "data-href": node.attrs.href, contenteditable: "false", class: "my-2 w-fit max-w-full cursor-pointer rounded-xl border border-primary/30 bg-primary px-4 py-2.5 text-center text-sm font-semibold text-primary-foreground break-words" }), node.attrs.label];
  },
});

type Props = {
  initialSubject: JSONContent;
  initialBody: JSONContent;
  samples: Record<string, string>;
  disabled: boolean;
  onChange: (subject: string, body: JSONContent) => void;
  onPendingChange: (pending: boolean) => void;
};

type Selection = { field: "subject" | "body"; from: number; to: number };
type ButtonDraft = { label: string; href: string; position?: number; kind: "button" | "link" };
const defaults = { label: "Acessar meu convite", href: "{{link_convite}}" };
const linkChoices = [{ value: "{{link_convite}}", label: "Abrir o convite" }, { value: "{{link_dashboard}}", label: "Abrir a área do convidado" }];

export function EmailVisualEditor({ initialSubject, initialBody, samples, disabled, onChange, onPendingChange }: Props) {
  const selection = useRef<Selection>({ field: "body", from: 1, to: 1 });
  const subjectRef = useRef<Editor | null>(null);
  const bodyRef = useRef<Editor | null>(null);
  const changeRef = useRef(onChange);
  useLayoutEffect(() => { changeRef.current = onChange; }, [onChange]);
  const [picker, setPicker] = useState(false);
  const insertion = useRef<Selection>({ field: "body", from: 1, to: 1 });
  const [targetField, setTargetField] = useState<Selection["field"]>("body");
  const [search, setSearch] = useState("");
  const [buttonDraft, setButtonDraft] = useState<ButtonDraft | null>(null);
  const [error, setError] = useState("");
  const [selectedVariable, setSelectedVariable] = useState<{ field: "subject" | "body"; name: string; position: number } | null>(null);

  useEffect(() => { onPendingChange(buttonDraft !== null); }, [buttonDraft, onPendingChange]);

  function notify() {
    if (subjectRef.current && bodyRef.current) changeRef.current(plainEmailSubject(subjectRef.current.getJSON()), bodyRef.current.getJSON());
  }
  function remember(field: Selection["field"], editor: Editor) {
    const { from, to } = editor.state.selection;
    selection.current = { field, from, to };
    setTargetField(field);
  }
  function inspect(field: Selection["field"], editor: Editor) {
    remember(field, editor);
    const selected = editor.state.selection;
    if (selected instanceof NodeSelection && selected.node.type.name === "emailVariable") {
      setSelectedVariable({ field, name: selected.node.attrs.name, position: selected.from });
    } else setSelectedVariable(null);
  }

  const subject = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    extensions: [StarterKit.configure({ bold: false, italic: false, underline: false, strike: false, link: false, heading: false, bulletList: false, orderedList: false, listItem: false, blockquote: false, code: false, codeBlock: false, horizontalRule: false, hardBreak: false, dropcursor: false, gapcursor: false }), EmailVariable],
    content: initialSubject,
    editable: !disabled,
    enableInputRules: false,
    enablePasteRules: false,
    editorProps: {
      attributes: { role: "textbox", "aria-label": "Assunto do e-mail", class: "min-h-11 px-3 py-2.5 outline-none break-words [&_p]:m-0" },
      handleKeyDown: (_, event) => event.key === "Enter",
      handlePaste: (view, event) => {
        const value = event.clipboardData?.getData("text/plain");
        if (value === undefined) return false;
        event.preventDefault();
        view.dispatch(view.state.tr.insertText(value.replace(/[\r\n]+/g, " ")));
        return true;
      },
    },
    onCreate: ({ editor }) => { subjectRef.current = editor; },
    onFocus: ({ editor }) => remember("subject", editor),
    onSelectionUpdate: ({ editor }) => inspect("subject", editor),
    onUpdate: notify,
  });
  const body = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    extensions: [StarterKit.configure({ blockquote: false, code: false, codeBlock: false, horizontalRule: false, heading: { levels: [1, 2, 3] }, link: { openOnClick: false, autolink: false, linkOnPaste: false, isAllowedUri: url => safeEmailUrl(url) } }), EmailVariable, EmailButton],
    content: initialBody,
    editable: !disabled,
    editorProps: {
      attributes: { role: "textbox", "aria-label": "Mensagem do e-mail", "aria-multiline": "true", class: "cp-rich-content prose max-w-none min-h-64 p-3.5 outline-none break-words [&_p]:my-1.5 dark:prose-invert" },
      handleClickOn: (view, _pos, node, nodePos, _event, direct) => {
        if (!direct || node.type.name !== "emailButton" || !view.editable) return false;
        view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, nodePos)));
        setPicker(false);
        setError("");
        setButtonDraft({ kind: "button", label: node.attrs.label, href: node.attrs.href, position: nodePos });
        return true;
      },
    },
    onCreate: ({ editor }) => { bodyRef.current = editor; const end = PMSelection.atEnd(editor.state.doc); selection.current = { field: "body", from: end.from, to: end.to }; },
    onFocus: ({ editor }) => remember("body", editor),
    onSelectionUpdate: ({ editor }) => inspect("body", editor),
    onUpdate: notify,
  });

  useEffect(() => { subject?.setEditable(!disabled && !picker && !buttonDraft, false); body?.setEditable(!disabled && !picker && !buttonDraft, false); }, [subject, body, disabled, picker, buttonDraft]);

  function insertVariable(name: string) {
    const { field, from, to } = insertion.current;
    const editor = field === "subject" ? subject : body;
    if (!editor || disabled) return;
    editor.setEditable(true, false);
    editor.chain().focus().insertContentAt({ from, to }, { type: "emailVariable", attrs: { name } }).run();
    setPicker(false); setSelectedVariable(null); setSearch("");
  }
  function openPicker() {
    if (buttonDraft || disabled) return;
    setButtonDraft(null); setSearch(""); insertion.current = { ...selection.current }; setTargetField(selection.current.field); setPicker(value => !value);
  }
  function editSelectedVariable() {
    if (!selectedVariable || buttonDraft || disabled) return;
    selection.current = { field: selectedVariable.field, from: selectedVariable.position, to: selectedVariable.position + 1 };
    openPicker();
  }
  function removeVariable() {
    if (!selectedVariable || picker || buttonDraft || disabled) return;
    const editor = selectedVariable.field === "subject" ? subject : body;
    editor?.chain().focus().deleteRange({ from: selectedVariable.position, to: selectedVariable.position + 1 }).run();
    setSelectedVariable(null); setPicker(false);
  }
  function openButton(kind: ButtonDraft["kind"]) {
    if (!body || buttonDraft || picker || disabled) return;
    if (selection.current.field === "subject") {
      const end = PMSelection.atEnd(body.state.doc);
      selection.current = { field: "body", from: end.from, to: end.to };
      body.view.dispatch(body.state.tr.setSelection(end));
    }
    setPicker(false); setError("");
    insertion.current = { ...selection.current };
    setButtonDraft(kind === "button" ? { kind, ...defaults } : { kind, label: body.state.doc.textBetween(selection.current.from, selection.current.to, " ") || "Abrir link", href: "" });
  }
  function applyButton() {
    if (!body || !buttonDraft || disabled) return;
    const label = buttonDraft.label.trim(), href = buttonDraft.href.trim();
    if (!label || label.length > 120 || href.length > 2048 || !safeEmailUrl(href, buttonDraft.kind === "button")) {
      setError("Informe um texto e um endereço válido (http ou https)."); return;
    }
    body.setEditable(true, false);
    if (buttonDraft.kind === "link") {
      body.chain().focus().insertContentAt({ from: insertion.current.from, to: insertion.current.to }, { type: "text", text: label, marks: [{ type: "link", attrs: { href } }] }).run();
    } else if (buttonDraft.position !== undefined) {
      const node = body.state.doc.nodeAt(buttonDraft.position);
      if (node?.type.name === "emailButton") body.view.dispatch(body.state.tr.setNodeMarkup(buttonDraft.position, undefined, { label, href }));
    } else {
      const from = insertion.current.from;
      const resolved = body.state.doc.resolve(Math.min(from, body.state.doc.content.size));
      // Insert after the current paragraph/list, keeping all existing text intact.
      const position = resolved.depth ? resolved.after(1) : from;
      body.chain().focus().insertContentAt(position, [{ type: "emailButton", attrs: { label, href } }, { type: "paragraph" }]).run();
    }
    setButtonDraft(null); setError("");
  }
  function duplicateButton() {
    if (!body || buttonDraft?.position === undefined || disabled) return;
    const { label, href, position } = buttonDraft;
    if (!label.trim() || !safeEmailUrl(href.trim(), true)) { setError("Revise o texto e o destino do botão."); return; }
    body.setEditable(true, false);
    body.chain().focus().insertContentAt(position + 1, [{ type: "emailButton", attrs: { label: label.trim(), href: href.trim() } }, { type: "paragraph" }]).run();
    setButtonDraft(null);
  }
  function removeButton() {
    if (!body || buttonDraft?.position === undefined) return;
    body.setEditable(true, false);
    const node = body.state.doc.nodeAt(buttonDraft.position);
    if (node?.type.name === "emailButton") body.chain().focus().deleteRange({ from: buttonDraft.position, to: buttonDraft.position + node.nodeSize }).run();
    setButtonDraft(null);
  }
  function focusBody() {
    if (!body || picker || buttonDraft || disabled) return null;
    if (selection.current.field === "subject") {
      const end = PMSelection.atEnd(body.state.doc);
      body.view.dispatch(body.state.tr.setSelection(end));
    }
    return body.chain().focus();
  }
  const formats = [{ name: "Negrito", mark: "bold", Icon: Bold }, { name: "Itálico", mark: "italic", Icon: Italic }, { name: "Sublinhado", mark: "underline", Icon: Underline }, { name: "Riscado", mark: "strike", Icon: Strikethrough }] as const;
  const destination = buttonDraft && linkChoices.some(item => item.value === buttonDraft.href) ? buttonDraft.href : "custom";

  return <fieldset disabled={disabled} className="min-w-0 space-y-3">
    <div className="space-y-1.5">
      <label className="text-sm font-semibold">Assunto do e-mail</label>
      <div className="min-w-0 rounded-xl border border-border bg-background focus-within:ring-2 focus-within:ring-primary/30"><EditorContent editor={subject} /></div>
    </div>
    <div className="space-y-1.5">
      <p className="text-sm font-semibold">Mensagem</p>
      <div className="min-w-0 rounded-xl border border-border bg-background">
        <div role="toolbar" aria-label="Formatação da mensagem" className="flex flex-wrap items-center gap-0.5 border-b border-border p-1.5">
          {formats.map(({ name, mark, Icon }) => <Button key={mark} type="button" variant={body?.isActive(mark) ? "secondary" : "ghost"} className="size-10 p-0" title={name} aria-label={name} aria-pressed={body?.isActive(mark) ?? false} onMouseDown={e => e.preventDefault()} onClick={() => focusBody()?.toggleMark(mark).run()}><Icon /></Button>)}
          <Button type="button" variant="ghost" className="size-10 p-0" aria-label="Título" onMouseDown={e => e.preventDefault()} onClick={() => focusBody()?.toggleHeading({ level: 2 }).run()}><Heading2 /></Button>
          <Button type="button" variant="ghost" className="size-10 p-0" aria-label="Lista" onMouseDown={e => e.preventDefault()} onClick={() => focusBody()?.toggleBulletList().run()}><List /></Button>
          <Button type="button" variant="ghost" className="size-10 p-0" aria-label="Lista numerada" onMouseDown={e => e.preventDefault()} onClick={() => focusBody()?.toggleOrderedList().run()}><ListOrdered /></Button>
          <Button type="button" variant="ghost" className="size-10 p-0" aria-label="Inserir link" onMouseDown={e => e.preventDefault()} onClick={() => openButton("link")}><Link2 /></Button>
          <Button type="button" variant="ghost" className="size-10 p-0" aria-label="Desfazer" onClick={() => focusBody()?.undo().run()}><Undo2 /></Button>
          <Button type="button" variant="ghost" className="size-10 p-0" aria-label="Refazer" onClick={() => focusBody()?.redo().run()}><Redo2 /></Button>
          <div className="flex w-full flex-wrap gap-1 border-t border-border pt-1">
            <Button type="button" variant="ghost" className="min-h-11 text-primary" onMouseDown={e => e.preventDefault()} onClick={openPicker}><Plus /> Personalizar mensagem</Button>
            <Button type="button" variant="ghost" className="min-h-11" onMouseDown={e => e.preventDefault()} onClick={() => openButton("button")}><Plus /> Adicionar botão</Button>
          </div>
        </div>
        {selectedVariable && !picker && <div className="flex flex-wrap items-center gap-1 border-b border-border bg-muted/30 px-2 py-1"><span className="mr-auto text-xs">{variableLabel(selectedVariable.name)}</span><Button type="button" variant="ghost" size="sm" onMouseDown={e => e.preventDefault()} onClick={editSelectedVariable}><Pencil /> Trocar</Button><Button type="button" variant="ghost" size="sm" onMouseDown={e => e.preventDefault()} onClick={removeVariable}><Trash2 /> Remover</Button></div>}
        {picker && <section aria-label="Informações personalizadas" className="space-y-2 border-b border-border bg-muted/20 p-3">
          <div className="flex items-center justify-between gap-2"><p className="text-sm font-semibold">O que deseja incluir no {targetField === "subject" ? "assunto" : "texto"}?</p><Button type="button" variant="ghost" size="sm" onClick={() => setPicker(false)}>Fechar</Button></div>
          <ControlInput aria-label="Buscar informação" placeholder="Buscar informação" className="h-10 w-full" value={search} onChange={e => setSearch(e.target.value)} />
          <div className="max-h-52 space-y-1 overflow-y-auto">
            {EMAIL_VARIABLES.filter(v => v.description.toLocaleLowerCase("pt-BR").includes(search.toLocaleLowerCase("pt-BR"))).map(v => <ControlButton type="button" key={v.name} className="block min-h-11 w-full rounded-lg px-2 py-1.5 text-left hover:bg-primary/10" onClick={() => insertVariable(v.name)}><span className="block text-sm font-medium">{v.description}</span><span className="block truncate text-xs text-muted-foreground">Ex.: {samples[v.name] || "Não informado"}</span></ControlButton>)}
          </div>
        </section>}
        {buttonDraft && <section aria-label="Configurar botão ou link" className="space-y-2 border-b border-border bg-muted/20 p-3">
          <p className="text-sm font-semibold">{buttonDraft.kind === "button" ? "Personalizar botão" : "Inserir link"}</p>
          <label className="block space-y-1 text-xs font-medium">Texto<ControlInput className="h-10 w-full" maxLength={120} value={buttonDraft.label} onChange={e => setButtonDraft({ ...buttonDraft, label: e.target.value })} /></label>
          {buttonDraft.kind === "button" && <label className="block space-y-1 text-xs font-medium">Para onde leva?<ControlSelect aria-label="Destino do botão" className="min-h-11 w-full rounded-lg border border-border bg-background px-2 text-sm" value={destination} onChange={e => setButtonDraft({ ...buttonDraft, href: e.target.value === "custom" ? "" : e.target.value })}>{linkChoices.map(choice => <option key={choice.value} value={choice.value}>{choice.label}</option>)}<option value="custom">Usar outro link</option></ControlSelect></label>}
          {(destination === "custom" || buttonDraft.kind === "link") && <label className="block space-y-1 text-xs font-medium">Endereço do link<ControlInput type="url" inputMode="url" className="h-10 w-full" placeholder="https://..." maxLength={2048} value={buttonDraft.href} onChange={e => setButtonDraft({ ...buttonDraft, href: e.target.value })} /></label>}
          {error && <p role="alert" className="text-xs text-app-danger-ink">{error}</p>}
          <div className="flex flex-wrap items-center justify-end gap-2">{buttonDraft.position !== undefined && <Button type="button" variant="ghost" className="mr-auto" onClick={removeButton}><Trash2 /> Excluir</Button>}{buttonDraft.position !== undefined && <Button type="button" variant="ghost" onClick={duplicateButton}>Duplicar</Button>}<Button type="button" variant="ghost" onClick={() => setButtonDraft(null)}>Cancelar</Button><Button type="button" onClick={applyButton}>Aplicar</Button></div>
        </section>}
        <EditorContent editor={body} />
      </div>
      <p className="text-xs leading-5 text-muted-foreground">Toque ou clique no texto para inserir informações. Elas são preenchidas automaticamente para cada convidado. Toque em um botão para personalizá-lo.</p>
    </div>
  </fieldset>;
}
