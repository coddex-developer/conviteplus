import { Suspense, type ReactNode } from "react";
import { OrganizerHeader } from "@/components/organizer/organizer-header";
import { BillingLiveRefresh } from "@/components/organizer/billing-live-refresh";
import { organizerBillingVersion } from "@/lib/organizer-billing-version";
import { getOrganizerBillingSummary, requireOrganizerPage } from "@/lib/organizer-page";
import OrganizationDB from "@/models/OrganizationDB";
import { PageSpinner } from "@/components/ui/page-spinner";

export const metadata = { title: "ConvitePlus | Organizador" };

async function OrganizerShell({ children }: { children: ReactNode }) {
  const scope = await requireOrganizerPage();
  const [organization, billing] = await Promise.all([
    OrganizationDB.findById(scope.organizationId).select("name").lean(),
    getOrganizerBillingSummary(String(scope.organizationId)),
  ]);

  return (
    <div className="app-scope min-h-dvh bg-app-canvas text-app-ink lg:flex">
      <BillingLiveRefresh key={String(scope.organizationId)} initialVersion={organizerBillingVersion(billing)} />
      <OrganizerHeader organization={organization?.name ?? "Organização"} availableCredits={billing.availableCredits} />
      <main data-dashboard-content id="main-content" className="mx-auto min-w-0 flex-1 px-4 py-6 pb-[calc(6.5rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-9 lg:max-w-none lg:px-8 lg:pb-9 print:py-0">
        {children}
      </main>
    </div>
  );
}

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<PageSpinner label="Carregando área do organizador" />}>
      <OrganizerShell>{children}</OrganizerShell>
    </Suspense>
  );
}
