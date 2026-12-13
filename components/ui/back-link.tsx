import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { cn } from "cn";
import type { ComponentProps } from "react";

type BackLinkProps = Omit<ComponentProps<typeof Link>, "children"> & { children: React.ReactNode };

export function BackLink({ children, className, ...props }: BackLinkProps) {
  return (
    <Link {...props} className={cn("inline-flex min-h-11 w-fit max-w-full items-center gap-2 rounded-full border border-app-line bg-app-surface px-4 py-2 text-sm font-semibold text-app-ink shadow-app-xs transition-colors hover:border-app-brand/40 hover:bg-app-brand-soft hover:text-app-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-app-ring/45", className)}>
      <ArrowLeft aria-hidden="true" className="size-4 shrink-0" />
      <span className="min-w-0 break-words">{children}</span>
    </Link>
  );
}
