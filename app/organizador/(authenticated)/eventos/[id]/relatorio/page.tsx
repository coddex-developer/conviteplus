import { Suspense } from "react";
import { organizerEventReport } from "@/features/events/server/event-report";
import { OrganizerEventReport } from "@/components/organizer/organizer-event-report";
import { PageSpinner } from "@/components/ui/page-spinner";
async function Report({ params }: { params: Promise<{ id: string }> }) { return <OrganizerEventReport data={await organizerEventReport((await params).id)} />; }
export default function Page(props: { params: Promise<{ id: string }> }) { return <Suspense fallback={<PageSpinner label="Preparando relatório do evento" />}><Report {...props} /></Suspense>; }
