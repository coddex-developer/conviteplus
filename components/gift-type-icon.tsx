import { Gift } from "lucide-react";

export function GiftTypeIcon({ kind, className = "size-5" }: { kind?: "physical" | "pix"; className?: string }) {
  return kind === "pix" ? <svg aria-hidden="true" viewBox="0 0 24 24" className={className} fill="#32BCAD"><path d="M6.4 4.6 10 1a2.8 2.8 0 0 1 4 0l3.6 3.6h-1.1c-1 0-1.8.4-2.5 1.1l-1.3 1.4a1 1 0 0 1-1.4 0L9.9 5.7a3.5 3.5 0 0 0-2.5-1.1H6.4ZM6.4 19.4H7.5c1 0 1.8-.4 2.5-1.1l1.3-1.4a1 1 0 0 1 1.4 0l1.4 1.4a3.5 3.5 0 0 0 2.5 1.1h1L14 23a2.8 2.8 0 0 1-4 0l-3.6-3.6Z"/><path d="M5 6h2.5c.6 0 1.1.2 1.5.6l1.4 1.5a2.3 2.3 0 0 0 3.2 0L15 6.6c.4-.4.9-.6 1.5-.6H19l4 4a2.8 2.8 0 0 1 0 4l-4 4h-2.5c-.6 0-1.1-.2-1.5-.6l-1.4-1.5a2.3 2.3 0 0 0-3.2 0L9 17.4c-.4.4-.9.6-1.5.6H5l-4-4a2.8 2.8 0 0 1 0-4l4-4Z"/></svg> : <Gift aria-hidden="true" className={className}/>;
}
