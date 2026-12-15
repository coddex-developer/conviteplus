"use client";
import { RichTextRenderer } from "@/components/ui/rich-text/rich-text-renderer";
import { ChristmasGarland, ChristmasTree } from "@/components/christmas-invitation-art";
import { BotecoArt, BotecoStrokes, HalloweenArt } from "@/components/invitation-theme-art";
import { themedInvitationFonts } from "@/lib/themed-invitation-fonts";
import { invitationFontVariables } from "@/lib/invitation-fonts";
import { useEffect, useState } from "react";
import { CalendarPlus, Gift, MapPin } from "lucide-react";
import { calendarLinks, Countdown, eventDateParts, InvitationDateDisplay } from "./invitation-date-display";
export { InvitationDateDisplay } from "./invitation-date-display";
import { DialogTrigger } from "@/components/ui/dialog";
import {
  getInvitationTemplate,
  invitationAgeLabel,
  invitationReadableInk,
  pintadinhaPortrait,
  hasFixedChildThemeArt,
  INVITATION_FONT_OPTIONS,
  type InvitationDesign,
} from "@/lib/invitation-design";

export type InvitationAppearanceEvent = Pick<
  import("@/lib/event-management-types").EventCore,
  "eventName" | "dateOfEvent" | "timeOfEvent" | "addressOfEvent" | "city" | "state"
> & {
  image?: string;
  locationUrl?: string;
};

type InvitationFamily =
  | "editorial"
  | "botanical"
  | "celebration"
  | "black-gold"
  | "baby"
  | "reveal";

function familyForLayout(layout: ReturnType<typeof getInvitationTemplate>["layout"]): InvitationFamily {
  if (["bilhete", "diploma"].includes(layout)) return "black-gold";
  if (["festa", "varal", "disco", "polaroid", "cartaz"].includes(layout)) return "celebration";
  if (["lua", "nuvem", "janela", "livro"].includes(layout)) return "baby";
  if (["dueto", "envelope", "palpite"].includes(layout)) return "reveal";
  if (["curva", "arco", "moldura", "mesa"].includes(layout)) return "botanical";
  return "editorial";
}

function InvitationTitle({ title }: { title: string }) {
  const pair = title.split(/\s+&\s+/);
  if (pair.length !== 2 || !pair[0] || !pair[1]) return <>{title}</>;
  return (
    <>
      <span>{pair[0]}</span>
      <span className="invitation-appearance__title-separator">&amp;</span>
      <span>{pair[1]}</span>
    </>
  );
}

export function InvitationAppearance({
  design,
  event,
  compact = false,
  catalogThumbnail = false,
  previewMode = false,
  showMapLink = true,
  showGiftAction = false,
}: {
  design: InvitationDesign;
  event: InvitationAppearanceEvent;
  compact?: boolean;
  catalogThumbnail?: boolean;
  previewMode?: boolean;
  showMapLink?: boolean;
  showGiftAction?: boolean;
}) {
  const staticPresentation = compact || catalogThumbnail;
  const template = getInvitationTemplate(design.template);
  const family = familyForLayout(template.layout);
  const fixedThemeArt = hasFixedChildThemeArt(template);
  const portrait = pintadinhaPortrait(template, event.image);
  const image = fixedThemeArt ? template.photo : event.image || template.photo;
  const [dimensions, setDimensions] = useState<{ source: string; ratio: number } | null>(null);
  useEffect(() => {
    let active = true;
    const picture = new window.Image();
    picture.onload = () => { if (active && picture.naturalHeight) setDimensions({ source: image, ratio: picture.naturalWidth / picture.naturalHeight }); };
    picture.src = image;
    return () => { active = false; picture.onload = null; };
  }, [image]);
  const ratio = dimensions?.source === image ? dimensions.ratio : null;
  const orientation = ratio == null ? "unknown" : ratio < 0.92 ? "vertical" : ratio > 1.08 ? "horizontal" : "square";
  const calendar = calendarLinks(event);
  const ageLabel = invitationAgeLabel(design);
  const ageLine = ageLabel ? <p className="invitation-appearance__eyebrow invitation-appearance__age">{ageLabel}</p> : null;
  const [appleDevice, setAppleDevice] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setAppleDevice(/iPhone|iPad|iPod|Macintosh/i.test(navigator.userAgent)), 0);
    return () => window.clearTimeout(timer);
  }, []);
  const ornament = design.ornament === "flowers"
    ? "/invite-assets/flores.webp"
    : design.ornament === "leaves"
      ? "/invite-assets/eucalipto.webp"
      : null;

  if (template.collectionEdition) {
    const edition = template.collectionEdition;
    const pintadinha = edition === "pintadinha-quintal" || edition === "pintadinha-bolo";
    const spiderMan = edition === "spider-man-aventura";
    const themedChild = pintadinha || spiderMan;
    const customCover = !themedChild && Boolean(event.image && event.image !== template.photo);
    const framed = edition === "arch" || edition === "botanical";
    const heading = <header className="cp-collection-heading">
      {!themedChild && <p className="invitation-appearance__eyebrow">{design.subtitle || "VOCÊ ESTÁ CONVIDADO"}</p>}
      <h2 className="invitation-appearance__title"><InvitationTitle title={event.eventName} /></h2>
      {themedChild ? <>{(ageLabel || (design.subtitle.trim().toLocaleLowerCase("pt-BR") !== "outros" && design.subtitle)) && <p className="cp-pintadinha-ribbon">{ageLabel || design.subtitle}</p>}{ageLabel && design.subtitle && design.subtitle.trim().toLocaleLowerCase("pt-BR") !== "outros" && <p className="invitation-appearance__eyebrow">{design.subtitle}</p>}</> : ageLine}
    </header>;
    const cover = <div className="invitation-appearance__art cp-collection-cover">
      <div role="img" aria-label={themedChild ? `Personagens e cenário de ${template.theme}` : `Imagem do evento ${event.eventName}`} className="invitation-appearance__image" style={{backgroundImage: `url(${JSON.stringify(image)})`, backgroundPosition: themedChild ? "50% 50%" : `${design.photoPositionX}% ${design.photoPositionY}%`}} />
    </div>;
    const framedPortrait = portrait && themedChild ? <div className="cp-pintadinha-portrait-slot">
      <div className="cp-pintadinha-portrait-frame">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="cp-pintadinha-portrait" src={portrait} alt={`Foto de ${event.eventName}`} style={{objectPosition: `${design.photoPositionX}% ${design.photoPositionY}%`}} />
      </div>
    </div> : null;
    const message = design.blocks.includes("message") && (design.messageRich || design.message || design.descriptionRich) ? <div className="cp-collection-message">
      {design.messageRich ? <RichTextRenderer value={design.messageRich} fallback={design.message} className="invitation-appearance__rich-message"/> : design.message && <p className="invitation-appearance__message">{design.message}</p>}
      {design.descriptionRich && <RichTextRenderer value={design.descriptionRich} className="invitation-appearance__rich-message"/>}
    </div> : null;
    const details = (design.blocks.includes("schedule") || design.blocks.includes("venue")) && <div className="cp-collection-details">
      {design.blocks.includes("schedule") && (spiderMan ? <div className="cp-spider-schedule"><InvitationDateDisplay mode={design.dateDisplay} date={event.dateOfEvent} time={event.timeOfEvent} previewMode={previewMode} compact={staticPresentation}/></div> : <InvitationDateDisplay mode={design.dateDisplay} date={event.dateOfEvent} time={event.timeOfEvent} previewMode={previewMode} compact={staticPresentation}/>)}
      {design.blocks.includes("venue") && <div className="invitation-appearance__venue"><p className="invitation-appearance__venue-name">{event.addressOfEvent}</p><p>{event.city}, {event.state}</p></div>}
    </div>;
    const extras = !staticPresentation && <>
      {design.attentionMessage && <p className="invitation-appearance__attention">{design.attentionMessage}</p>}
      {(Boolean(showMapLink && event.locationUrl) || Boolean(design.giftsEnabled && showGiftAction) || Boolean(calendar)) && <nav aria-label="Ações do convite" className="invitation-appearance__actions">
        {showMapLink && event.locationUrl && <a href={event.locationUrl} rel="noopener noreferrer" target="_blank"><MapPin aria-hidden="true"/><span>Localização</span></a>}
        {design.giftsEnabled && showGiftAction && <DialogTrigger type="button" className="invitation-gift-action"><Gift aria-hidden="true"/><span>{themedChild ? "Lista de presentes" : "Presentes"}</span></DialogTrigger>}
        {calendar && <a href={appleDevice ? calendar.apple : calendar.google} target={appleDevice ? undefined : "_blank"} rel={appleDevice ? undefined : "noopener noreferrer"}><CalendarPlus aria-hidden="true"/><span>Salvar no calendário</span></a>}
      </nav>}
    </>;
    const body = <div className="cp-collection-body">{message}{details}{extras}</div>;
    return <article
      data-photo-orientation={orientation}
      data-invitation-layout={template.layout}
      data-invitation-template={template.id}
      data-invitation-edition={edition}
      data-custom-cover={customCover ? "true" : undefined}
      className={["invitation-appearance","cp-collection",compact ? "invitation-appearance--compact" : "",invitationFontVariables].join(" ")}
      style={{
        "--invitation-background": design.colors.background,
        "--invitation-card": design.colors.card,
        "--invitation-text": design.colors.text,
        "--invitation-accent": design.colors.button,
        "--cp-action-ink": invitationReadableInk(design.colors.button),
        "--invite-title-font": INVITATION_FONT_OPTIONS[design.titleFont === "model" ? (template.modelTitleFont ?? "cormorant") : design.titleFont].family,
        "--invite-body-font": INVITATION_FONT_OPTIONS[design.bodyFont === "model" ? (template.modelBodyFont ?? "outfit") : design.bodyFont].family,
        "--collection-image-width": themedChild ? "100%" : `${design.photoWidth}%`,
        "--collection-art": `url(${JSON.stringify(template.photo)})`,
      } as React.CSSProperties}>
      {edition === "cinema" ? <>{cover}<div className="invitation-appearance__paper cp-collection-paper">{heading}{body}</div></>
        : themedChild ? <>{cover}<div className="invitation-appearance__paper cp-collection-paper">{framedPortrait}{heading}{body}</div></>
        : framed ? <div className="invitation-appearance__paper cp-collection-paper">
            <span className="cp-collection-frame" aria-hidden="true"/>
            <span className="cp-collection-emblem" aria-hidden="true">{edition === "arch" ? "✦" : "♡"}</span>
            {heading}{customCover && cover}{body}
          </div>
        : edition === "editorial" ? <div className="invitation-appearance__paper cp-collection-paper">
            <div className="cp-editorial-masthead" aria-hidden="true"><span>CELEBRAÇÃO</span><span>EDIÇÃO ESPECIAL</span></div>
            {heading}<div className="cp-editorial-feature">{message}{cover}</div>{details}{extras}
          </div>
        : edition === "collage" ? <div className="invitation-appearance__paper cp-collection-paper">
            <div className="cp-collage-top">{cover}{heading}</div>
            <div className="cp-collage-bottom">{details}<span className="cp-collage-decoration" aria-hidden="true"/></div>
            {message}{extras}
          </div>
        : edition === "storybook" || edition === "worlds" ? <div className="invitation-appearance__paper cp-collection-paper">
            {heading}{cover}{body}<span className="cp-book-ribbon" aria-hidden="true"/>
          </div>
        : edition === "duet" ? <div className="invitation-appearance__paper cp-collection-paper">
            {heading}{cover}{body}
          </div>
        : edition === "letter" ? <div className="invitation-appearance__paper cp-collection-paper">
            <span className="cp-letter-seal" aria-hidden="true">♡</span>{heading}{body}{cover}
          </div>
        : <>{cover}<div className="invitation-appearance__paper cp-collection-paper">{heading}{body}</div></>}
      {ornament && <span className="cp-collection-ornament" aria-hidden="true" style={{backgroundImage:`url(${JSON.stringify(ornament)})`}}/>}
    </article>;
  }

  if (template.layout === "christmas") {
    const parts = eventDateParts(event.dateOfEvent);
    const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(event.dateOfEvent);
    const date = dateMatch ? new Date(Date.UTC(Number(dateMatch[1]), Number(dateMatch[2])-1, Number(dateMatch[3]))) : null;
    const month = date ? new Intl.DateTimeFormat("pt-BR",{month:"short",timeZone:"UTC"}).format(date).replace(".","") : "";
    const weekday = date ? new Intl.DateTimeFormat("pt-BR",{weekday:"long",timeZone:"UTC"}).format(date) : "";
    return <article
      data-photo-orientation={orientation} data-invitation-layout="christmas" data-invitation-family={family}
      className={["invitation-appearance","cp-xmas-invitation","cp-xmas-art-colors",compact?"invitation-appearance--compact":"",invitationFontVariables].join(" ")}
      style={{
        "--invitation-background":design.colors.background,
        "--invitation-card":design.colors.card,
        "--invitation-text":design.colors.text,
        "--invitation-accent":design.colors.button,
        "--cp-xmas-on-accent":invitationReadableInk(design.colors.button),
        ...(design.titleFont!=="model"?{"--invite-title-font":INVITATION_FONT_OPTIONS[design.titleFont]?.family}:{}),
        ...(design.bodyFont!=="model"?{"--invite-body-font":INVITATION_FONT_OPTIONS[design.bodyFont]?.family}:{}),
      } as React.CSSProperties}>
      <ChristmasGarland/>
      <header className="cp-xmas-hero">
        <p className="cp-xmas-kicker">{design.subtitle||"Com carinho, você está convidado"}</p>
        <h2 className="invitation-appearance__title">{event.eventName}</h2>
        {ageLine}
        <span className="cp-xmas-divider" aria-hidden="true">❧ ✦ ❧</span>
      </header>
      {image!==template.photo&&<div className="invitation-appearance__art cp-xmas-photo" style={{width:design.photoWidth+"%"}}>
        <div role="img" aria-label={"Imagem do evento "+event.eventName} className="invitation-appearance__image" style={{backgroundImage:"url("+JSON.stringify(image)+")",backgroundPosition:design.photoPositionX+"% "+design.photoPositionY+"%"}}/>
        {ornament&&!compact&&<><span aria-hidden="true" className="invitation-appearance__ornament invitation-appearance__ornament--left" style={{backgroundImage:"url("+JSON.stringify(ornament)+")"}}/><span aria-hidden="true" className="invitation-appearance__ornament invitation-appearance__ornament--right" style={{backgroundImage:"url("+JSON.stringify(ornament)+")"}}/></>}
      </div>}
      <div className="invitation-appearance__paper cp-xmas-paper">
        {design.blocks.map(block=>{
          if(block==="message")return <div key={block} className="cp-xmas-message">
            {(design.messageRich||design.message)&&(design.messageRich?<RichTextRenderer value={design.messageRich} fallback={design.message} className="invitation-appearance__rich-message"/>:<p className="invitation-appearance__message">{design.message}</p>)}
            {design.descriptionRich&&<RichTextRenderer value={design.descriptionRich} className="invitation-appearance__rich-message"/>}
          </div>;
          if(block==="schedule")return <section key={block} className="cp-xmas-schedule">
            {(compact||design.dateDisplay!=="countdown")&&(dateMatch&&date&&!Number.isNaN(date.getTime())?<div className="cp-xmas-date-row"><div className="cp-xmas-date-side">{weekday}</div><div className="cp-xmas-date-center"><span>{month}</span><strong>{dateMatch[3]}</strong><span>{dateMatch[1]}</span></div><div className="cp-xmas-date-side">{event.timeOfEvent}<small>HORAS</small></div></div>:<p>{parts.date} · {event.timeOfEvent}</p>)}
            {!staticPresentation&&design.dateDisplay!=="date"&&<Countdown date={event.dateOfEvent} time={event.timeOfEvent} previewMode={previewMode}/>}
          </section>;
          return <section key={block} className="cp-xmas-venue"><p className="cp-xmas-kicker">Local</p><p className="invitation-appearance__venue-name">{event.addressOfEvent}</p><p>{[event.city,event.state].filter(Boolean).join(" · ")}</p></section>;
        })}
        {!staticPresentation&&design.attentionMessage&&<p className="invitation-appearance__attention">{design.attentionMessage}</p>}
        {!staticPresentation&&<nav aria-label="Ações do convite" className="invitation-appearance__actions cp-xmas-actions">
          {showMapLink&&event.locationUrl&&<a href={event.locationUrl} rel="noopener noreferrer" target="_blank"><MapPin aria-hidden="true"/><span>Como chegar</span></a>}
          {calendar&&<a href={appleDevice?calendar.apple:calendar.google} target={appleDevice?undefined:"_blank"} rel={appleDevice?undefined:"noopener noreferrer"}><CalendarPlus aria-hidden="true"/><span>Salvar na agenda</span></a>}
          {design.giftsEnabled&&showGiftAction&&<DialogTrigger type="button" className="invitation-gift-action"><Gift aria-hidden="true"/><span>Lista de presentes</span></DialogTrigger>}
        </nav>}
        {!staticPresentation&&<p className="cp-xmas-wishes">Feliz Natal! Te espero lá.</p>}
      </div>
      <div className="cp-xmas-art-footer"><ChristmasTree lit compact/></div>
    </article>;
  }

  if (template.layout === "boteco" || template.layout === "halloween") {
    const boteco = template.layout === "boteco";
    const showSchedule = design.blocks.includes("schedule");
    const showVenue = design.blocks.includes("venue");
    const parts = eventDateParts(event.dateOfEvent);
    return <article
      data-photo-orientation={orientation}
      data-invitation-layout={template.layout}
      data-invitation-family={family}
      className={["invitation-appearance", "cp-themed-invitation", compact ? "invitation-appearance--compact" : "", invitationFontVariables, themedInvitationFonts].join(" ")}
      style={{
        "--invitation-background": design.colors.background,
        "--invitation-card": design.colors.card,
        "--invitation-text": design.colors.text,
        "--invitation-accent": design.colors.button,
        "--cp-theme-on-accent": invitationReadableInk(design.colors.button),
        ...(design.titleFont !== "model" ? { "--invite-title-font": INVITATION_FONT_OPTIONS[design.titleFont]?.family } : {}),
        ...(design.bodyFont !== "model" ? { "--invite-body-font": INVITATION_FONT_OPTIONS[design.bodyFont]?.family } : {}),
      } as React.CSSProperties}
    >
      <header className="cp-theme-hero">
        {boteco ? <BotecoStrokes/> : <span className="cp-halloween-stars" aria-hidden="true">✦ · ☾ · ✦</span>}
        <p className="cp-theme-kicker">{design.subtitle || "Você está convidado"}</p>
        <p className="cp-theme-headline">{boteco ? "Bora comemorar?" : "Uma noite de mistérios"}</p>
        <h2 className="invitation-appearance__title">{event.eventName}</h2>
        {ageLine}
        {boteco ? <svg aria-hidden="true" className="cp-boteco-underline" viewBox="0 0 230 34"><path d="M11 4Q-2 28 37 24L198 16Q225 7 216 29M96 5L85 31M113 5L103 31" stroke="#e9b519" strokeWidth="7" fill="none" strokeLinecap="round"/></svg> : null}
      </header>
      <div className="invitation-appearance__art cp-theme-photo" style={{width:design.photoWidth+"%"}}>
        <div aria-label={"Imagem do evento "+event.eventName} className="invitation-appearance__image" role="img" style={{backgroundImage:"url("+JSON.stringify(image)+")",backgroundPosition:design.photoPositionX+"% "+design.photoPositionY+"%"}}/>
        {ornament && !compact && <><span aria-hidden="true" className="invitation-appearance__ornament invitation-appearance__ornament--left" style={{backgroundImage:"url("+JSON.stringify(ornament)+")"}}/><span aria-hidden="true" className="invitation-appearance__ornament invitation-appearance__ornament--right" style={{backgroundImage:"url("+JSON.stringify(ornament)+")"}}/></>}
      </div>
      {boteco ? <BotecoArt/> : <HalloweenArt/>}
      <div className="invitation-appearance__paper cp-theme-paper">
        {design.blocks.includes("message") && (design.messageRich || design.message) && (design.messageRich ? <RichTextRenderer value={design.messageRich} fallback={design.message} className="invitation-appearance__rich-message"/> : <p className="invitation-appearance__message">{design.message}</p>)}
        {design.blocks.includes("message") && design.descriptionRich && <RichTextRenderer value={design.descriptionRich} className="invitation-appearance__rich-message"/>}
        {showSchedule && design.dateDisplay !== "date" && !staticPresentation && <section className="cp-theme-countdown"><InvitationDateDisplay mode="countdown" date={event.dateOfEvent} time={event.timeOfEvent} previewMode={previewMode} countdownLabel={boteco ? "Falta pouco pro brinde!" : undefined}/></section>}
        {(showSchedule || showVenue || !compact) && <div className="cp-theme-receipt">
          <p className="cp-theme-receipt__caption">{boteco ? "Anota aí, garçom!" : "A noite está marcada"}</p>
          <div className="cp-theme-receipt__heading"><strong>{boteco ? "COMANDA" : "O ENCONTRO"}</strong><span>{boteco ? "Mesa da festa" : "Prepare sua fantasia"}</span></div>
          {showSchedule && (design.dateDisplay !== "countdown" || compact) && <>
            <div className="cp-theme-receipt__row"><span>Data</span><i aria-hidden="true"/><strong>{parts.date}</strong></div>
            <div className="cp-theme-receipt__row"><span>Horário</span><i aria-hidden="true"/><strong>{event.timeOfEvent}</strong></div>
          </>}
          {showVenue && <>
            <div className="cp-theme-receipt__row"><span>Local</span><i aria-hidden="true"/><strong>{event.addressOfEvent}</strong></div>
            <div className="cp-theme-receipt__row"><span>Cidade</span><i aria-hidden="true"/><strong>{[event.city,event.state].filter(Boolean).join(" · ")}</strong></div>
          </>}
          {!staticPresentation && design.attentionMessage && <p className="invitation-appearance__attention">{design.attentionMessage}</p>}
          {!staticPresentation && <nav aria-label="Ações do convite" className="invitation-appearance__actions cp-theme-actions">
            {showMapLink && event.locationUrl && <a href={event.locationUrl} rel="noopener noreferrer" target="_blank"><MapPin aria-hidden="true"/><span>Ver no mapa</span></a>}
            {calendar && <a href={appleDevice ? calendar.apple : calendar.google} target={appleDevice ? undefined : "_blank"} rel={appleDevice ? undefined : "noopener noreferrer"}><CalendarPlus aria-hidden="true"/><span>Salvar na agenda</span></a>}
            {design.giftsEnabled && showGiftAction && <DialogTrigger type="button" className="invitation-gift-action"><Gift aria-hidden="true"/><span>Lista de presentes</span></DialogTrigger>}
          </nav>}
          {!staticPresentation && <p className="cp-theme-total">{boteco ? "Sua presença não tem preço!" : "Te espero… se tiver coragem!"}</p>}
        </div>}
        {boteco ? <BotecoStrokes/> : <span className="cp-halloween-stars" aria-hidden="true">✦ · ☾ · ✦</span>}
      </div>
    </article>;
  }

  return (
    <article
      data-photo-orientation={orientation}
      data-invitation-family={family}
      data-invitation-layout={template.layout}
      data-invitation-template={template.id}
      className={`invitation-appearance ${compact ? "invitation-appearance--compact" : ""} ${invitationFontVariables}`}
      style={{
        "--invitation-background": design.colors.background,
        "--invitation-card": design.colors.card,
        "--invitation-text": design.colors.text,
        "--invitation-accent": design.colors.button,
        ...(design.titleFont !== "model" ? { "--invite-title-font": INVITATION_FONT_OPTIONS[design.titleFont]?.family } : template.modelTitleFont ? { "--invite-title-font": INVITATION_FONT_OPTIONS[template.modelTitleFont].family } : {}),
        ...(design.bodyFont !== "model" ? { "--invite-body-font": INVITATION_FONT_OPTIONS[design.bodyFont]?.family } : template.modelBodyFont ? { "--invite-body-font": INVITATION_FONT_OPTIONS[template.modelBodyFont].family } : {}),
      } as React.CSSProperties}
    >
      <div className="invitation-appearance__art">
        <div
          aria-label={`Imagem do evento ${event.eventName}`}
          className="invitation-appearance__image"
          role="img"
          style={{
            backgroundImage: `linear-gradient(180deg, transparent 55%, rgba(20, 15, 14, 0.2)), url(${JSON.stringify(image)})`,
            backgroundPosition: `${design.photoPositionX}% ${design.photoPositionY}%`,
          }}
        />
        {ornament && !compact && (
          <>
            <span
              aria-hidden="true"
              className="invitation-appearance__ornament invitation-appearance__ornament--left"
              style={{ backgroundImage: `url(${JSON.stringify(ornament)})` }}
            />
            <span
              aria-hidden="true"
              className="invitation-appearance__ornament invitation-appearance__ornament--right"
              style={{ backgroundImage: `url(${JSON.stringify(ornament)})` }}
            />
          </>
        )}
      </div>

      <div className="invitation-appearance__paper">
        <p className="invitation-appearance__eyebrow">
          {design.subtitle || (compact ? "CONVITE ESPECIAL" : "VOCÊ ESTÁ CONVIDADO")}
        </p>

        <h2 className="invitation-appearance__title">
          <InvitationTitle title={event.eventName} />
        </h2>
        {ageLine}

        {design.blocks.includes("message") && (design.messageRich || design.message) && (
          design.messageRich ? <RichTextRenderer value={design.messageRich} fallback={design.message} className="invitation-appearance__rich-message"/> : <p className="invitation-appearance__message">{design.message}</p>
        )}
        {design.blocks.includes("message") && design.descriptionRich && <RichTextRenderer value={design.descriptionRich} className="invitation-appearance__rich-message"/>}

        {!compact && <span aria-hidden="true" className="invitation-appearance__rule" />}

        {design.blocks.includes("schedule") && <InvitationDateDisplay mode={design.dateDisplay} date={event.dateOfEvent} time={event.timeOfEvent} previewMode={previewMode} compact={staticPresentation} />}

        {design.blocks.includes("venue") && (
          <div className="invitation-appearance__venue">
            <p className="invitation-appearance__venue-name">{event.addressOfEvent}</p>
            <p>{event.city}, {event.state}</p>
          </div>
        )}

        {!staticPresentation && design.attentionMessage && (
          <p className="invitation-appearance__attention">{design.attentionMessage}</p>
        )}

        {!staticPresentation && (
          <nav aria-label="Ações do convite" className="invitation-appearance__actions">
            {showMapLink && event.locationUrl && (
              <a href={event.locationUrl} rel="noopener noreferrer" target="_blank">
                <MapPin aria-hidden="true" />
                <span>Localização</span>
              </a>
            )}
            {design.giftsEnabled && showGiftAction && (
              <DialogTrigger type="button" className="invitation-gift-action">
                <Gift aria-hidden="true" />
                <span>Presentes</span>
              </DialogTrigger>
            )}
            {calendar && (
              <a href={appleDevice ? calendar.apple : calendar.google} target={appleDevice ? undefined : "_blank"} rel={appleDevice ? undefined : "noopener noreferrer"}>
                <CalendarPlus aria-hidden="true" />
                <span>Salvar no calendário</span>
              </a>
            )}
          </nav>
        )}
      </div>
    </article>
  );
}
