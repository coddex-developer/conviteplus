import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return <div className="space-y-4 p-5"><span className="sr-only" role="status">Carregando…</span><Skeleton className="h-9 w-40" /><Skeleton className="h-32 w-full" /></div>;
}
