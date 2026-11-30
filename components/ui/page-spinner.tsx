import { LoaderCircle } from "lucide-react";

export function PageSpinner({
  label = "Carregando",
  mode = "screen",
}: {
  label?: string;
  mode?: "screen" | "section";
}) {
  return (
    <div
      aria-live="polite"
      aria-label={label}
      className={
        mode === "screen"
          ? "app-scope flex min-h-screen items-center justify-center bg-app-canvas px-4 text-app-ink"
          : "flex min-h-40 w-full items-center justify-center px-4 py-10 text-app-ink"
      }
      role="status"
    >
      <LoaderCircle aria-hidden="true" className="size-8 animate-spin text-app-brand" />
    </div>
  );
}
