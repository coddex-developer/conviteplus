import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { AppThemeProvider } from "./app-theme";
import { parseTheme } from "./foundation/theme";

export async function AppThemeBoundary({ children }: { children: ReactNode }) {
  const theme = parseTheme((await cookies()).get("cp_app_theme")?.value);
  // The server renders the persisted value; media queries resolve "system" before first paint.
  return <AppThemeProvider initialTheme={theme}>{children}</AppThemeProvider>;
}
