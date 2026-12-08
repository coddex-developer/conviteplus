"use client";

import { useState, type CSSProperties, type FormEvent } from "react";
import { ControlButton, ControlInput, ControlSelect, ControlTextarea } from "@/components/ui/controls";
import { InvitationButton } from "@/components/ui/invitation-controls";
import { ThemePicker } from "@/components/ui/app-theme";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";

/** Preview-only contract examples use the exact primitives used by application forms. */
export function ControlContracts() {
  const [controlled, setControlled] = useState("alpha");
  const [submitted, setSubmitted] = useState("");
  const [blurred, setBlurred] = useState("");
  const [file, setFile] = useState("");
  const [open, setOpen] = useState(false);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
    setSubmitted(JSON.stringify(Array.from(data, ([key, value]) => [key, typeof value === "string" ? value : value.name])));
  }
  return <main className="cp-foundation-shell min-h-dvh bg-app-canvas text-app-ink" data-control-contracts>
    <h1 className="cp-foundation-title">Controles compartilhados</h1>
    <ThemePicker/>
    <section className="cp-foundation-panel" data-testid="app-colors"><h2>Formulário de demonstração</h2>
      <form onSubmit={submit} className="grid gap-4">
        <label className="grid gap-2">Nome<ControlInput name="name" defaultValue="Convite" autoComplete="off"/></label>
        <label className="grid gap-2">Observação<ControlTextarea name="note" defaultValue="Descrição inicial"/></label>
        <label className="grid gap-2" htmlFor="required-kind">Categoria obrigatória</label>
        <ControlSelect id="required-kind" name="kind" defaultValue="" required onBlur={event => setBlurred(event.currentTarget.name)}>
          <option value="" disabled>Escolha uma categoria</option><option value="birthday">Aniversário</option><option value="wedding">Casamento</option><option value="blocked" disabled>Indisponível</option>
        </ControlSelect>
        <label className="grid gap-2">Opção livre<ControlSelect name="uncontrolled" defaultValue="two"><option value="one">Primeira opção</option><option value="two">Segunda opção</option></ControlSelect></label>
        <label className="grid gap-2">Opção controlada<ControlSelect name="controlled" value={controlled} onChange={event => setControlled(event.currentTarget.value)}><option value="alpha">Alfa</option><option value="beta">Beta</option></ControlSelect></label>
        <label className="flex items-center gap-2"><ControlInput type="checkbox" name="notify" defaultChecked value="yes"/>Receber avisos</label>
        <fieldset><legend>Visibilidade</legend><label className="flex items-center gap-2"><ControlInput type="radio" name="visibility" defaultChecked value="private"/>Privado</label><label className="flex items-center gap-2"><ControlInput type="radio" name="visibility" value="public"/>Público</label></fieldset>
        <label htmlFor="contract-file">Arquivo de exemplo</label><ControlInput id="contract-file" name="attachment" type="file" accept="image/png" onChange={event=>setFile(event.currentTarget.files?.[0]?.name??"")}/>
        <ControlInput type="hidden" name="metadata" value="preserved"/>
        <ControlInput name="disabled-field" value="omitted" disabled readOnly aria-label="Campo desativado"/>
        <div className="flex flex-wrap gap-3"><ControlButton name="intent" value="save">Salvar demonstração</ControlButton><ControlButton type="reset">Restaurar formulário</ControlButton><ControlButton type="button" onClick={()=>setOpen(true)}>Abrir diálogo de tema</ControlButton></div>
      </form>
      <output data-testid="submitted">{submitted}</output><output data-testid="blurred">{blurred}</output><output data-testid="file">{file}</output>
    </section>
    <section className="invitation-view" data-testid="protected-invitation" style={{ "--rsvp-accent": "#315bb1" } as CSSProperties}><h2>Prévia preservada</h2><InvitationButton type="button" className="invitation-rsvp-panel__primary">Responder convite</InvitationButton></section>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent><DialogTitle>Preferências no diálogo</DialogTitle><DialogDescription>Os controles mantêm o tema e o foco.</DialogDescription><label className="grid gap-2">Seleção no diálogo<ControlSelect defaultValue="light"><option value="light">Opção clara</option><option value="dark">Opção escura</option></ControlSelect></label></DialogContent></Dialog>
  </main>;
}
