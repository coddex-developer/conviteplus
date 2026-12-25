"use client";
import Image from "next/image";
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Plus,
  Menu,
  X,
} from "lucide-react";

type Example = {
  title: string;
  headline: string;
  detail: string;
  photo: string;
  date: string;
  theme: string;
};
export function Showcase({
  items,
  hero = false,
}: {
  items: Example[];
  hero?: boolean;
}) {
  const slides = hero ? [items[1], items[0], items[2]] : items;
  const [index, setIndex] = useState(hero ? 1 : 0);
  const dialog = useRef<HTMLDialogElement>(null);
  const touch = useRef<number | null>(null);
  const current = slides[index];
  function move(offset: number) {
    setIndex((i) => (i + offset + slides.length) % slides.length);
  }
  return (
    <div
      className={hero ? "leaf-show hero-show" : "leaf-show gallery-show"}
      role="group"
      aria-label={hero ? "Convites em destaque" : "Inspirações de convites"}
      onKeyDown={(e) => {
        if (dialog.current?.open) return;
        if (e.key === "ArrowRight") move(1);
        if (e.key === "ArrowLeft") move(-1);
      }}
    >
      <div
        className="leaf-track"
        onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touch.current === null) return;
          const dx = e.changedTouches[0].clientX - touch.current;
          if (Math.abs(dx) > 44) move(dx > 0 ? -1 : 1);
          touch.current = null;
        }}
      >
        {slides.map((item, i) => {
          const distance = (i - index + slides.length) % slides.length;
          const side =
            distance === 0
              ? "current"
              : distance === 1
                ? "next"
                : distance === slides.length - 1
                  ? "prev"
                  : "hidden";
          return (
            <button
              key={item.theme}
              data-side={side}
              hidden={side === "hidden"}
              tabIndex={hero || !distance ? 0 : -1}
              aria-label={"Ver " + item.title}
              onClick={() => {
                if (!hero && distance) {
                  setIndex(i);
                  return;
                }
                setIndex(i);
                dialog.current?.showModal();
              }}
            >
              <Image
                src={item.photo}
                alt=""
                fill
                loading={hero ? "eager" : "lazy"}
                sizes={
                  hero
                    ? "(max-width: 700px) 86vw, 42vw"
                    : "(max-width: 700px) 86vw, 60vw"
                }
                unoptimized={item.photo.endsWith(".svg")}
              />
              {hero ? (
                <span>
                  {item.title}
                  <Plus size={17} />
                </span>
              ) : (
                <span>
                  <small>{item.title}</small>
                  {item.headline}
                  <ArrowUpRight />
                </span>
              )}
            </button>
          );
        })}
        {!hero && (
          <>
            <button
              className="leaf-arrow"
              aria-label="Convite anterior"
              onClick={() => move(-1)}
            >
              <ArrowLeft />
            </button>
            <button
              className="leaf-arrow"
              aria-label="Próximo convite"
              onClick={() => move(1)}
            >
              <ArrowRight />
            </button>
          </>
        )}
      </div>
      <div className="leaf-dots">
        {slides.map((item, i) => (
          <button
            key={item.theme}
            aria-label={"Exibir " + item.title}
            aria-pressed={index === i}
            onClick={() => setIndex(i)}
          />
        ))}
      </div>
      {!hero && <p aria-live="polite">{current.detail}</p>}
      <dialog
        ref={dialog}
        aria-label="Prévia do convite"
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current?.close();
        }}
      >
        <article>
          <button
            aria-label="Fechar prévia"
            onClick={() => dialog.current?.close()}
          >
            <X />
          </button>
          <div className="leaf-cover">
            <Image
              src={current.photo}
              alt=""
              fill
              sizes="500px"
              unoptimized={current.photo.endsWith(".svg")}
            />
          </div>
          <small>{current.date}</small>
          <h2>{current.headline}</h2>
          <p>{current.detail}</p>
          <Link href="/entrar" className="leaf-action" data-home-cta="create">
            Criar meu convite <ArrowUpRight size={17} />
          </Link>
        </article>
      </dialog>
    </div>
  );
}

export function Process({
  steps,
}: {
  steps: { image: string; title: string; text: string }[];
}) {
  const [step, setStep] = useState(0);
  const photos = ["casal", "baloes", "mesa"];
  return (
    <>
      <div className="leaf-cards" key={step}>
        <figure>
          <Image
            src={steps[step].image}
            alt=""
            width={560}
            height={340}
            unoptimized
          />
          <figcaption>Passo 0{step + 1}</figcaption>
        </figure>
        <figure>
          <Image
            src={"/invite-assets/" + photos[step] + ".jpg"}
            width={480}
            height={350}
            alt=""
          />
          <figcaption>{steps[step].title}</figcaption>
        </figure>
      </div>
      <div className="leaf-switch" role="group" aria-label="Etapas">
        {steps.map((s, i) => (
          <button
            key={s.title}
            aria-pressed={step === i}
            onClick={() => setStep(i)}
          >
            {["Criar", "Compartilhar", "Acompanhar"][i]}
          </button>
        ))}
      </div>
      <p aria-live="polite">{steps[step].text}</p>
    </>
  );
}

export function Finale({ children }: { children: ReactNode }) {
  const [night, setNight] = useState(true);
  return (
    <section id="organizador" data-night={night}>
      <Image src="/invite-assets/festa.jpg" alt="" fill sizes="100vw" />
      <Image src="/invite-assets/baloes.jpg" alt="" fill sizes="100vw" />
      <div>{children}</div>
      <div className="leaf-switch">
        <button aria-pressed={!night} onClick={() => setNight(false)}>
          ☀ Dia
        </button>
        <button aria-pressed={night} onClick={() => setNight(true)}>
          ☾ Noite
        </button>
      </div>
    </section>
  );
}

export function SectionNav() {
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLButtonElement>(null);
  return (
    <nav
      aria-label="Navegação da página"
      className="leaf-menu"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          setOpen(false);
          menu.current?.focus();
        }
      }}
    >
      <button
        ref={menu}
        aria-label="Menu da página"
        aria-controls="leaf-sections"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {open ? <X size={19} /> : <Menu size={19} />}
      </button>
      <div id="leaf-sections" className="leaf-links" data-open={open}>
        {Object.entries({
          "como-funciona": "Como funciona",
          modelos: "Inspirações",
          experiencia: "Demonstração",
          solucoes: "Recursos",
          faq: "Dúvidas",
        }).map(([id, label]) => (
          <a href={"#" + id} key={id} onClick={() => setOpen(false)}>
            {label}
          </a>
        ))}
      </div>
    </nav>
  );
}
