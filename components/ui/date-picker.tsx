"use client";

import { useCallback, useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import { cn } from "cn";
import { dateStringInTimeZone } from "@/lib/timezone";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

const monthFormatter = new Intl.DateTimeFormat("pt-BR", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const dateFormatter = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const dayLabelFormatter = new Intl.DateTimeFormat("pt-BR", {
  weekday: "long",
  day: "2-digit",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const weekdays = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

function parseIsoDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

function isoDate(year: number, monthIndex: number, day: number) {
  return [
    year,
    String(monthIndex + 1).padStart(2, "0"),
    String(day).padStart(2, "0"),
  ].join("-");
}

function monthStart(value: string) {
  const parsed = parseIsoDate(value);
  if (!parsed) return null;
  return new Date(Date.UTC(parsed.year, parsed.month - 1, 1));
}

function moveMonth(value: Date, amount: number) {
  return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth() + amount, 1));
}

function displayDate(value: string) {
  const parsed = parseIsoDate(value);
  if (!parsed) return "";
  return dateFormatter.format(
    new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day)),
  );
}

export function DatePicker({
  id,
  name,
  value,
  onChange,
  min,
  max,
  label,
  placeholder = "Selecionar data",
  required = false,
  disabled = false,
  invalid = false,
  allowClear = true,
  compact = false,
  inline = false,
  className,
}: {
  id: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  label: string;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  allowClear?: boolean;
  compact?: boolean;
  inline?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [viewMonth, setViewMonth] = useState(
    () => monthStart(value) ?? monthStart(min ?? "") ?? monthStart(dateStringInTimeZone()) ?? new Date(),
  );
  const cells = useMemo(() => {
    const year = viewMonth.getUTCFullYear();
    const month = viewMonth.getUTCMonth();
    const firstWeekday = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7;
    const totalDays = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    return [
      ...Array.from({ length: firstWeekday }, () => null),
      ...Array.from({ length: totalDays }, (_, index) => isoDate(year, month, index + 1)),
    ];
  }, [viewMonth]);

  const previousMonth = moveMonth(viewMonth, -1);
  const nextMonth = moveMonth(viewMonth, 1);
  const previousEnd = isoDate(
    previousMonth.getUTCFullYear(),
    previousMonth.getUTCMonth(),
    new Date(Date.UTC(
      previousMonth.getUTCFullYear(),
      previousMonth.getUTCMonth() + 1,
      0,
    )).getUTCDate(),
  );
  const nextStart = isoDate(
    nextMonth.getUTCFullYear(),
    nextMonth.getUTCMonth(),
    1,
  );
  const canGoPrevious = !min || previousEnd >= min;
  const canGoNext = !max || nextStart <= max;

  const changeOpen = useCallback((next: boolean) => {
    if (next && disabled) return;
    if (next) {
      const today = dateStringInTimeZone();
      const preferred = value || (min && today < min ? min : max && today > max ? max : today);
      const target = monthStart(preferred);
      if (target) setViewMonth(current => current.getTime() === target.getTime() ? current : target);
    }
    setOpen(current => current === next ? current : next);
  }, [disabled, value, min, max]);

  function select(day: string) {
    onChange(day);
    setOpen(false);
    if(inline)document.getElementById(id)?.focus();
  }

  const selectedLabel = value ? (compact && parseIsoDate(value) ? value.split("-").reverse().join("/") : displayDate(value)) : "";
  const today = dateStringInTimeZone();
  const todayAllowed = (!min || today >= min) && (!max || today <= max);

  const triggerProps = {
    id, type: "button" as const, disabled,
    "aria-controls": id+"-calendar",
    "aria-label": label+(value?": "+displayDate(value):""),
    "data-invalid": invalid?"true":undefined,
    className:cn("professional-date-picker__trigger",compact&&"professional-date-picker__trigger--compact",className),
  };
  const triggerContent=<><span className={selectedLabel?"":"professional-date-picker__placeholder"}>{selectedLabel||placeholder}</span><CalendarDays aria-hidden="true"/></>;
  const calendar=<>
          <div className="professional-date-picker__month-nav">
            <button
              aria-label="Mês anterior"
              disabled={!canGoPrevious}
              onClick={() => setViewMonth(previousMonth)}
              type="button"
            >
              <ChevronLeft aria-hidden="true" />
            </button>
            <strong aria-live="polite">{monthFormatter.format(viewMonth)}</strong>
            <button
              aria-label="Próximo mês"
              disabled={!canGoNext}
              onClick={() => setViewMonth(nextMonth)}
              type="button"
            >
              <ChevronRight aria-hidden="true" />
            </button>
          </div>

          <div className="professional-date-picker__weekdays" aria-hidden="true">
            {weekdays.map((weekday) => <span key={weekday}>{weekday}</span>)}
          </div>
          <div className="professional-date-picker__grid" role="grid">
            {cells.map((day, index) => {
              if (!day) return <span aria-hidden="true" key={`empty-${index}`} />;
              const parsed = parseIsoDate(day)!;
              const unavailable = Boolean(
                (min && day < min) ||
                (max && day > max),
              );
              const selected = day === value;
              const isToday = day === today;
              return (
                <button
                  aria-label={dayLabelFormatter.format(
                    new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day)),
                  )}
                  aria-selected={selected}
                  data-selected={selected ? "true" : undefined}
                  data-today={isToday ? "true" : undefined}
                  disabled={unavailable}
                  key={day}
                  onClick={() => select(day)}
                  role="gridcell"
                  type="button"
                >
                  {parsed.day}
                </button>
              );
            })}
          </div>

          <div className="professional-date-picker__footer">
            <button
              disabled={!todayAllowed}
              onClick={() => {
                if (todayAllowed) select(today);
              }}
              type="button"
            >
              Hoje
            </button>
            {allowClear && !required && value && (
              <button onClick={() => select("")} type="button">
                <X aria-hidden="true" />
                Limpar
              </button>
            )}
          </div>

  </>;
  return <>
    {name&&<input name={name} type="hidden" value={value} disabled={disabled}/>}
    {inline ? <>
      <button {...triggerProps} aria-expanded={open} onClick={()=>changeOpen(!open)}>{triggerContent}</button>
      {open&&!disabled&&<section id={id+"-calendar"} aria-label={label+" — calendário"} className="professional-date-picker-inline" onKeyDown={e=>{if(e.key==="Escape"){e.stopPropagation();changeOpen(false);document.getElementById(id)?.focus();}}}>
        <div className="flex items-center justify-between gap-2"><strong className="text-sm">{label}</strong><button type="button" aria-label="Fechar calendário" className="grid size-9 place-items-center rounded-lg border border-app-line" onClick={()=>{changeOpen(false);document.getElementById(id)?.focus();}}><X className="size-4"/></button></div>
        {calendar}
      </section>}
    </>:<Dialog onOpenChange={changeOpen} open={open}>
      <DialogTrigger {...triggerProps} aria-haspopup="dialog">{triggerContent}</DialogTrigger>
      <DialogContent className="professional-date-picker" id={id+"-calendar"} showCloseButton>
        <DialogHeader className="professional-date-picker__header"><DialogTitle>{label}</DialogTitle><DialogDescription>Escolha um dia disponível. Dias indisponíveis ficam desativados.</DialogDescription></DialogHeader>
        {calendar}
      </DialogContent>
    </Dialog>}
  </>;
}
