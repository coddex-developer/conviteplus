
import type { ReactNode } from "react";
import { PublicNavbar } from "@/components/public-navbar";
export default function Layout({ children }: { children: ReactNode }) {
  return <div className="app-scope min-h-dvh bg-app-canvas text-app-ink">
    <PublicNavbar />
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">{children}</main>
  </div>;
}
