import { Skeleton } from "@/components/ui/skeleton";

/** Match the event overview while its server and client requests are pending. */
export function EventOverviewSkeleton() {
  return <div role="status" aria-label="Carregando informações do evento" data-event-overview-skeleton className="mx-auto w-full min-w-0 space-y-3 p-3 sm:space-y-4 sm:p-4">
    <span className="sr-only">Carregando informações do evento…</span>
    <div aria-hidden="true" className="space-y-3 sm:space-y-4">
      <section className="space-y-4 rounded-[1.35rem] border border-app-line bg-app-surface p-4 sm:p-7">
        <div className="grid grid-cols-[minmax(64px,25%)_minmax(0,1fr)] items-center gap-3 sm:gap-6">
          <Skeleton className="aspect-square w-full max-w-40 rounded-xl motion-reduce:animate-none" />
          <div className="min-w-0 space-y-3"><Skeleton className="h-7 w-3/4 motion-reduce:animate-none"/><Skeleton className="h-4 w-1/2 motion-reduce:animate-none"/><Skeleton className="h-4 w-2/3 motion-reduce:animate-none"/><Skeleton className="h-6 w-24 motion-reduce:animate-none"/></div>
        </div>
        <div className="flex gap-2"><Skeleton className="h-11 flex-1 rounded-xl motion-reduce:animate-none"/><Skeleton className="h-11 flex-1 rounded-xl motion-reduce:animate-none"/><Skeleton className="size-11 rounded-xl motion-reduce:animate-none"/></div>
      </section>
      <div className="flex min-w-0 gap-2 overflow-hidden">{[0,1,2,3].map(item=><Skeleton key={item} className="h-10 min-w-12 flex-1 rounded-lg motion-reduce:animate-none"/>)}</div>
      <div className="grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-4">{Array.from({length:7},(_,i)=><div key={i} className={`flex min-w-0 items-center gap-3 rounded-xl border border-app-line bg-app-surface p-3 ${i===6?"col-span-2":""}`}><Skeleton className="size-9 shrink-0 rounded-full motion-reduce:animate-none"/><div className="min-w-0 flex-1 space-y-2"><Skeleton className="h-6 w-12 max-w-full motion-reduce:animate-none"/><Skeleton className="h-3 w-4/5 motion-reduce:animate-none"/></div></div>)}</div>
      <Skeleton className="h-36 w-full rounded-xl motion-reduce:animate-none"/>
    </div>
  </div>;
}
