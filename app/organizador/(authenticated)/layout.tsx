import { AppThemeBoundary } from "@/components/ui/app-theme-server";
import { Suspense, type ReactNode } from "react";
import { OrganizerHeader } from "@/components/organizer/organizer-header";
import { BillingLiveRefresh } from "@/components/organizer/billing-live-refresh";
import { organizerBillingVersion } from "@/lib/organizer-billing-version";
import { getOrganizerBillingSummary, requireOrganizerPage } from "@/lib/organizer-page";
import OrganizationDB from "@/models/OrganizationDB";
import UserDB from "@/models/UserDB";
import SubscriptionDB from "@/models/SubscriptionDB";
import { resolveProfilePicture } from "@/lib/shared-profile-picture";
import { SubscriptionReminder } from "@/components/organizer/subscription-reminder";
import { PageSpinner } from "@/components/ui/page-spinner";

export const metadata = { title: "ConvitePlus | Organizador", robots: { index: false, follow: false } };

async function OrganizerShell({ children }: { children: ReactNode }) {
  const scope = await requireOrganizerPage();
  const [organization, billing, user, subscription] = await Promise.all([
    OrganizationDB.findById(scope.organizationId).select("name").lean(),
    getOrganizerBillingSummary(String(scope.organizationId)),
    UserDB.findOne({_id: scope.userId, role:"organizer", active:true}).select("name login googlePicture profilePicture profilePictureUpdatedAt emailVerifiedAt").lean(),
    SubscriptionDB.findOne({organizationId: scope.organizationId}).select("planName expiresAt providerSubscriptionId").lean(),
  ]);

  const active = billing.subscriptionStatus === "active" || billing.subscriptionStatus === "cancellation_scheduled";
  return (
    <AppThemeBoundary><div className="app-scope min-h-dvh bg-app-canvas text-app-ink lg:flex">
      <BillingLiveRefresh key={String(scope.organizationId)} initialVersion={organizerBillingVersion(billing)} />
      <OrganizerHeader organization={organization?.name ?? "Organização"} availableCredits={billing.availableCredits} profile={{name:user?.name ?? "Organizador", email:user?.login ?? "", picture:await resolveProfilePicture("organizer",user)}} activePlan={active ? billing.subscription?.planName ?? null : null} />
      <SubscriptionReminder hasCredits={billing.availableCredits > 0} organizationId={String(scope.organizationId)} planName={subscription?.planName ?? null} expiresAt={subscription?.expiresAt?.toISOString() ?? null} status={billing.subscriptionStatus} recurring={Boolean(subscription?.providerSubscriptionId) && billing.subscriptionStatus === "active"} />
      <main data-dashboard-content id="main-content" className="mx-auto min-w-0 flex-1 px-4 py-6 pb-[calc(6.5rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-9 lg:max-w-none lg:px-8 lg:pb-9 print:py-0">
        {children}
      </main>
    </div></AppThemeBoundary>
  );
}

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<PageSpinner label="Carregando área do organizador" />}>
      <OrganizerShell>{children}</OrganizerShell>
    </Suspense>
  );
}
