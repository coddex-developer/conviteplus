
import type { ReactNode } from "react";
import { PublicNavbar } from "@/components/public-navbar";
export default function Layout({ children }: { children: ReactNode }) {
  return <div className="app-scope min-h-dvh bg-app-canvas text-app-ink">
    <PublicNavbar />
    <main className="relative isolate mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-72 bg-[radial-gradient(circle_at_20%_10%,var(--app-brand-soft),transparent_48%),radial-gradient(circle_at_90%_20%,var(--app-accent-soft),transparent_42%)] opacity-70" />
      {children}
    </main>
  </div>;
}
