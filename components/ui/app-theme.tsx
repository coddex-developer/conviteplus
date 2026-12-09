"use client";

import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { Check, Monitor, Moon, Sun } from "lucide-react";
import { ControlButton } from "./controls";
import { AppToaster } from "./sonner";
import { PreserveInvitationIcons } from "./invitation-icons";
import { parseTheme, type AppTheme } from "./foundation/theme";
import "./foundation/foundation.css";
import "./app-theme.css";

export const APP_THEME_COOKIE = "cp_app_theme";
const ThemeContext = createContext<{ theme: AppTheme; changeTheme: (theme: AppTheme, origin?: { x: number; y: number }) => void } | null>(null);
export function appThemeCookie(value: AppTheme, secure: boolean) { return APP_THEME_COOKIE + "=" + parseTheme(value) + "; Path=/; Max-Age=31536000; SameSite=Lax" + (secure ? "; Secure" : ""); }
export function AppThemeProvider({ initialTheme, children }: { initialTheme: AppTheme; children: ReactNode }) {
  const [theme, setTheme] = useState(initialTheme);
  const changeTheme = (value: AppTheme, origin?: { x: number; y: number }) => {
    const next = parseTheme(value);
    if (next === theme) return;
    const apply = () => {
      document.cookie = appThemeCookie(next, window.location.protocol === "https:");
      setTheme(next);
      window.dispatchEvent(new CustomEvent("cp-app-theme-change", { detail: next }));
    };
    const root = document.documentElement;
    const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const resolvesDark = (value: AppTheme) => value === "dark" || (value === "system" && systemDark);
    if (!origin || resolvesDark(next) === resolvesDark(theme) || !document.startViewTransition ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches || root.classList.contains("cp-theme-reveal")) {
      apply();
      return;
    }
    const { x, y } = origin;
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    root.style.setProperty("--cp-reveal-x", x + "px");
    root.style.setProperty("--cp-reveal-y", y + "px");
    root.style.setProperty("--cp-reveal-radius", radius + "px");
    root.classList.add("cp-theme-reveal");
    const cleanup = () => {
      root.classList.remove("cp-theme-reveal");
      for (const key of ["--cp-reveal-x", "--cp-reveal-y", "--cp-reveal-radius"]) root.style.removeProperty(key);
    };
    try {
      const transition = document.startViewTransition(() => flushSync(apply));
      void transition.ready.catch(() => {});
      void transition.finished.then(cleanup, cleanup);
    } catch {
      cleanup();
      apply();
    }
  };
  useEffect(() => {
    const receive = (event: Event) => setTheme(parseTheme((event as CustomEvent).detail));
    window.addEventListener("cp-app-theme-change", receive);
    return () => window.removeEventListener("cp-app-theme-change", receive);
  }, []);
  return <ThemeContext.Provider value={{ theme, changeTheme }}><div className="cp-foundation-scope cp-app-theme" data-cp-theme={theme} data-theme={theme}>{children}<AppToaster theme={theme} position="top-right" richColors/></div></ThemeContext.Provider>;
}

/** Preserve the published invitation's portal DOM and root tokens inside an app shell. */
export function PreserveInvitationTheme({ children }: { children: ReactNode }) {
  return <ThemeContext.Provider value={null}><PreserveInvitationIcons>{children}</PreserveInvitationIcons></ThemeContext.Provider>;
}

/** Portal nodes inherit the same tokens through React context, without a body-wide remap. */
export function AppThemePortal({ children }: { children: ReactNode }) {
  const context = useContext(ThemeContext);
  return context ? <div className="cp-foundation-scope cp-app-theme" data-cp-theme={context.theme} data-theme={context.theme}>{children}</div> : children;
}
export function ThemePicker() {
  const context = useContext(ThemeContext);
  if (!context) return null;
  return <fieldset className="cp-theme-picker"><legend className="text-sm font-semibold">Aparência</legend><div className="cp-theme-options">
    {(["system", "light", "dark"] as const).map(theme => <ControlButton key={theme} type="button" aria-pressed={context.theme === theme} onClick={() => context.changeTheme(theme)}>{({ system: "Sistema", light: "Claro", dark: "Escuro" })[theme]}</ControlButton>)}
  </div></fieldset>;
}

const themeOptions = [
  { value: "light", label: "Claro", Icon: Sun },
  { value: "dark", label: "Escuro", Icon: Moon },
  { value: "system", label: "Sistema", Icon: Monitor },
] as const;

/** Compact, non-modal theme selector, kept within the themed shell. */
export function ThemeMenu() {
  const context = useContext(ThemeContext);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setOpen(false); trigger.current?.focus(); }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  if (!context) return null;
  const Active = themeOptions.find(option => option.value === context.theme)?.Icon ?? Monitor;
  return <div ref={root} className="relative shrink-0" onBlur={event => {
    if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }}>
    <ControlButton ref={trigger} type="button" aria-label="Alterar aparência" aria-expanded={open} aria-controls={open ? id : undefined}
      onClick={() => setOpen(value => !value)} className="inline-flex size-11 items-center justify-center rounded-app-lg hover:bg-app-surface-muted">
      <Active aria-hidden="true" className="size-5" />
    </ControlButton>
    {open && <div id={id} role="group" aria-label="Aparência" className="absolute right-0 top-full z-50 mt-2 w-44 rounded-app-xl border border-app-line bg-app-surface p-1.5 text-app-ink shadow-app-lg">
      <p className="px-2 py-1 text-xs font-semibold text-app-ink-muted">Aparência</p>
      {themeOptions.map(({value, label, Icon}) => <ControlButton key={value} type="button" aria-pressed={context.theme === value}
        className={`flex w-full items-center gap-2 rounded-app-lg px-2 text-sm ${context.theme === value ? "bg-app-brand-soft text-app-brand-ink" : "hover:bg-app-surface-muted"}`}
        onClick={event => {
          const rect = event.currentTarget.getBoundingClientRect();
          const origin = event.detail ? {x: event.clientX, y: event.clientY} : {x: rect.left + rect.width / 2, y: rect.top + rect.height / 2};
          flushSync(() => setOpen(false));
          trigger.current?.focus();
          context.changeTheme(value, origin);
        }}><Icon aria-hidden="true" className="size-4" />{label}{context.theme === value && <Check aria-hidden="true" className="ml-auto size-4" />}</ControlButton>)}
    </div>}
  </div>;
}
