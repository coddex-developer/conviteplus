"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { ControlButton } from "./controls";
import { AppToaster } from "./sonner";
import { PreserveInvitationIcons } from "./invitation-icons";
import { parseTheme, type AppTheme } from "./foundation/theme";
import "./foundation/foundation.css";
import "./app-theme.css";

export const APP_THEME_COOKIE = "cp_app_theme";
const ThemeContext = createContext<{ theme: AppTheme; changeTheme: (theme: AppTheme) => void } | null>(null);
export function appThemeCookie(value: AppTheme, secure: boolean) { return APP_THEME_COOKIE + "=" + parseTheme(value) + "; Path=/; Max-Age=31536000; SameSite=Lax" + (secure ? "; Secure" : ""); }
export function AppThemeProvider({ initialTheme, children }: { initialTheme: AppTheme; children: ReactNode }) {
  const [theme, setTheme] = useState(initialTheme);
  const changeTheme = (value: AppTheme) => {
    const next = parseTheme(value);
    document.cookie = appThemeCookie(next, window.location.protocol === "https:");
    setTheme(next);
    window.dispatchEvent(new CustomEvent("cp-app-theme-change", { detail: next }));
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
