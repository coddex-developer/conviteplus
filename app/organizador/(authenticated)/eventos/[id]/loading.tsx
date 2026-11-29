import { Skeleton } from "@/components/ui/skeleton";

export default function EventLoading() {
  return (
    <div className="grid gap-4">
      <span className="sr-only" role="status">Carregando informações do evento…</span>
      <Skeleton className="h-8 w-44" />
      <Skeleton className="h-36 w-full" />
    </div>
  );
}
