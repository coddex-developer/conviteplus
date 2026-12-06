"use client";

import { BrandLogo } from "@/components/brand-logo";
import Link from "next/link";
import { PublicAccountAccess } from "@/components/public-account-access";
import { cn } from "cn";

type Props = {
  className?: string;
  tagline?: string;
  onLogout?: () => void;
  loginReturnTo?: string;
};

export function PublicNavbar({
  className = "",
  tagline,
  onLogout,
  loginReturnTo,
}: Props) {
  return (
    <header
      className={cn(
        "sticky top-0 z-40 flex h-16 items-center justify-between border-b border-app-line/80 bg-app-canvas/88 px-3 backdrop-blur-xl sm:px-6",
        className
      )}
    >
      <Link
        aria-label="ConvitePlus, página inicial"
        className="flex min-w-0 items-center gap-3"
        href="/"
      >
        <BrandLogo alt="logo-icon" width={720} height={720} className="w-20 rounded bg-transparent"/>
      </Link>

      {tagline && (
        <span className="hidden rounded-full border border-app-line bg-app-surface px-3 py-1.5 text-xs font-medium text-app-ink-muted shadow-app-xs md:inline-flex">
          {tagline}
        </span>
      )}

      <div className="ml-auto flex min-w-0 items-center gap-1 sm:gap-3"><Link href="/ajuda" className="hidden text-sm font-medium text-app-ink-muted sm:inline">Ajuda</Link><PublicAccountAccess loginReturnTo={loginReturnTo} onGuestLogout={onLogout} /></div>
    </header>
  );
}
