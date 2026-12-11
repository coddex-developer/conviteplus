"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import dynamic from "next/dynamic";
import { ArrowLeft, ArrowRight, ArrowUpRight, Play, RotateCcw } from "lucide-react";
import { ControlButton, ControlInput, ControlSelect } from "@/components/ui/controls";
import { InvitationAppearance } from "@/components/invitation-appearance";
import { DEFAULT_INVITATION_DESIGN, INVITATION_TEMPLATE_CATALOG, OCCASION_CATALOG, designForTemplate, INVITATION_PALETTES, type InvitationDesign } from "@/lib/invitation-design";

const Opening = dynamic(() => import("@/components/invitation-opening").then(module => module.InvitationOpening), { loading: () => <p role="status" className="cp-demo-loading">Preparando a surpresa…</p> });

const categories = [
  { label:"Casamentos", photo:"/images/home/wedding.webp", filter:"casamento" },
  { label:"Aniversários", photo:"/images/home/birthday.webp", filter:"aniversario" },
  { label:"15 anos", photo:"/invite-assets/festa.jpg", filter:"quinze-anos" },
  { label:"Chá de bebê", photo:"/invite-assets/ursinho.jpg", filter:"cha-de-bebe" },
  { label:"Festas infantis", photo:"/invite-assets/baloes.jpg", filter:"festa-infantil" },
  { label:"Formaturas", photo:"/invite-assets/formatura.jpg", filter:"formatura" },
  { label:"Festas temáticas", photo:"/invite-assets/mesa.jpg", filter:"temas" },
  { label:"Datas especiais", photo:"/invite-assets/natal.svg", filter:"especiais" },
];
const palettes = ["original","salvia","champagne","noite","lilas"] as const;
const openings: {value: Exclude<InvitationDesign["opening"],"none">; label:string}[] = [
  {value:"envelope",label:"Envelope mágico"},{value:"balloons",label:"Estouro de balões"},{value:"christmas-star",label:"Estrela de Natal"},{value:"can",label:"Latinha de boteco"},{value:"pumpkin",label:"Halloween"},{value:"magic",label:"Revelação mágica"},
];

export function HomeModelExperience() {
  const [filter,setFilter]=useState("all");
  const [active,setActive]=useState(0);
  const [palette,setPalette]=useState<(typeof palettes)[number]>("original");
  const [title,setTitle]=useState("");
  const [opening,setOpening]=useState<Exclude<InvitationDesign["opening"],"none">>("envelope");
  const [phase,setPhase]=useState<"preview"|"opening"|"revealed">("preview");
  const [round,setRound]=useState(0);
  const filtered=INVITATION_TEMPLATE_CATALOG.filter(model=>filter==="all"||filter===model.occasion||(filter==="temas"&&["boteco-brasileiro","noite-de-halloween","poster-neon"].includes(model.id))||(filter==="especiais"&&["natal-encantado","lugar-a-mesa","dois-palpites"].includes(model.id)));
  const model=filtered[active]??INVITATION_TEMPLATE_CATALOG[0];
  const occasion=OCCASION_CATALOG.find(item=>item.id===model.occasion)!;
  const example=occasion.example;
  const design=designForTemplate({...DEFAULT_INVITATION_DESIGN,message:example.message},model.id);
  const personalized=palette==="original"?design:{...design,colors:INVITATION_PALETTES[palette]};
  const event={eventName:title.trim()||example.title,dateOfEvent:example.date,timeOfEvent:example.time,addressOfEvent:example.venue,city:"",state:""};

  function resetPreview() {setPhase("preview");setRound(value=>value+1);}
  function changeFilter(value:string){setFilter(value);setActive(0);setPalette("original");setTitle("");resetPreview();}
  function select(index:number){setActive(Math.max(0,Math.min(filtered.length-1,index)));setPalette("original");setTitle("");resetPreview();}
  function start(){setRound(value=>value+1);setPhase("opening");}

  return <section id="modelos" className="cp-home-section cp-home-discovery" aria-labelledby="models-title">
    <div className="cp-home-wrap">
      <p className="cp-home-kicker">Inspiração para cada ocasião</p>
      <h2 className="cp-home-heading" id="models-title">Para cada história, <em>um estilo.</em></h2>
      <p className="cp-home-lead">Escolha uma ocasião para descobrir modelos reais. Depois, experimente personalizar e abrir um convite.</p>
      <div className="cp-category-grid" aria-label="Filtrar por ocasião">
        {categories.map(category=><ControlButton key={category.filter} type="button" className="cp-category" aria-pressed={filter===category.filter} onClick={()=>changeFilter(filter===category.filter?"all":category.filter)}>
          <Image src={category.photo} alt="" width={320} height={210} unoptimized className="cp-category-photo"/>
          <span>{category.label}<ArrowUpRight size={17} aria-hidden="true"/></span>
        </ControlButton>)}
      </div>
      <div id="experiencia" className="cp-demo">
        <div className="cp-demo-copy">
          <p className="cp-home-kicker">Demonstração interativa</p>
          <h3>Não imagine.<br/><em>Experimente.</em></h3>
          <p>Este é um convite real do nosso catálogo, com dados de exemplo. Mude os detalhes e sinta como é receber uma surpresa.</p>
          <div className="cp-demo-fields">
            <label><span>Ocasião</span><ControlSelect value={filter} onChange={e=>changeFilter(e.target.value)}><option value="all">Todos os modelos</option>{OCCASION_CATALOG.map(item=><option value={item.id} key={item.id}>{item.label}</option>)}<option value="temas">Festas temáticas</option><option value="especiais">Datas especiais</option></ControlSelect></label>
            <label><span>Modelo</span><ControlSelect value={model.id} onChange={e=>select(filtered.findIndex(item=>item.id===e.target.value))}>{filtered.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}</ControlSelect></label>
            <label><span>Título do convite</span><ControlInput type="text" maxLength={45} placeholder={example.title} value={title} onChange={e=>{setTitle(e.target.value);if(phase!=="preview")resetPreview();}}/></label>
            <label><span>Paleta de cores</span><ControlSelect value={palette} onChange={e=>{setPalette(e.target.value as typeof palette);resetPreview();}}>{palettes.map(value=><option key={value} value={value}>{value==="original"?"Original do modelo":value.charAt(0).toUpperCase()+value.slice(1)}</option>)}</ControlSelect></label>
            <label className="cp-demo-wide"><span>Efeito de abertura</span><ControlSelect value={opening} onChange={e=>{setOpening(e.target.value as typeof opening);resetPreview();}}>{openings.map(item=><option key={item.value} value={item.value}>{item.label}</option>)}</ControlSelect></label>
          </div>
          <div className="cp-demo-actions"><ControlButton type="button" onClick={start} className="cp-home-primary"><Play size={17} aria-hidden="true"/> {phase==="opening"?"Reiniciar efeito":"Experimentar abertura"}</ControlButton><Link href="/entrar" className="cp-home-secondary" data-home-cta="create">Criar no Studio <ArrowUpRight size={17} aria-hidden="true"/></Link></div>
          <small>Sem cadastro para experimentar. O efeito e o modelo podem ser escolhidos separadamente.</small>
        </div>
        <div className="cp-demo-preview">
          <div className="cp-demo-top"><span><i aria-hidden="true"/> Prévia do convite</span>{phase!=="preview"&&<ControlButton type="button" className="cp-demo-reset" onClick={resetPreview}><RotateCcw size={15} aria-hidden="true"/> Voltar à prévia</ControlButton>}</div>
          <div className="cp-demo-phone" data-phase={phase}>
            {phase==="opening"?<Opening key={round} mode={opening} colors={personalized.colors} title={event.eventName} onReveal={()=>setPhase("revealed")} compact/>:<InvitationAppearance key={model.id} compact previewMode showMapLink={false} design={personalized} event={event}/>}
          </div>
          <div className="cp-gallery-controls">
            <ControlButton type="button" className="cp-demo-arrow" aria-label="Modelo anterior" disabled={active===0} onClick={()=>select(active-1)}><ArrowLeft size={20} aria-hidden="true"/></ControlButton>
            <div className="cp-gallery-label" aria-live="polite"><span>{occasion.label} · {active+1}/{filtered.length}</span><strong>{model.label}</strong></div>
            <ControlButton type="button" className="cp-demo-arrow" aria-label="Próximo modelo" disabled={active>=filtered.length-1} onClick={()=>select(active+1)}><ArrowRight size={20} aria-hidden="true"/></ControlButton>
          </div>
          <p className="cp-demo-caption">Prévia demonstrativa · explore no seu ritmo</p>
        </div>
      </div>
    </div>
  </section>;
}
