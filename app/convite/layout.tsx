import type { ReactNode } from "react";

// Convites são acessados por link; a indexação é bloqueada, mas isso não substitui a autorização.
export const metadata = { robots: { index: false, follow: false } };

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
