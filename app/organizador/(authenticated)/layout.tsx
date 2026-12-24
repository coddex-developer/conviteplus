import { AppThemeBoundary } from "@/components/ui/app-theme-server";
import { ProfileProvider } from "@/components/profile-switch";
import { hasLinkedProfile } from "@/lib/profile-switch";
import { Suspense, type ReactNode } from "react";
import { OrganizerDashboardShell } from "@/components/organizer/organizer-header";
import { BillingLiveRefresh } from "@/components/organizer/billing-live-refresh";
import { organizerBillingVersion } from "@/lib/organizer-billing-version";
import { getOrganizerBillingSummary, requireOrganizerPage } from "@/lib/organizer-page";
import OrganizationDB from "@/models/OrganizationDB";
import UserDB from "@/models/UserDB";
import SubscriptionDB from "@/models/SubscriptionDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import { ticketValue } from "@/lib/ticketing/settings";
import { resolveProfilePicture } from "@/lib/shared-profile-picture";
import { SubscriptionReminder } from "@/components/organizer/subscription-reminder";
import { PageSpinner } from "@/components/ui/page-spinner";
import { formatDateTimeInTimeZone } from "@/lib/timezone";
import { getBillingCatalog } from "@/lib/billing/catalog-service";
import { getMercadoPagoCheckout } from "@/lib/mercado-pago-checkout";

export const metadata = { title: "ConvitePlus | Organizador", robots: { index: false, follow: false } };

async function OrganizerShell({ children }: { children: ReactNode }) {
  const scope = await requireOrganizerPage();
  const [organization, billing, user, subscription, ticketing, owner] = await Promise.all([
    OrganizationDB.findById(scope.organizationId).select("name").lean(),
    getOrganizerBillingSummary(String(scope.organizationId)),
    UserDB.findOne({_id: scope.userId, role:"organizer", active:true}).select("name login googlePicture profilePicture profilePictureUpdatedAt emailVerifiedAt").lean(),
    SubscriptionDB.findOne({organizationId: scope.organizationId}).select("planName expiresAt providerSubscriptionId").lean(),
    ticketValue("TICKETING_EXPERIMENTAL"),
    OrganizationMemberDB.exists({ ...scope, role: "owner", active: true }),
  ]);

  const active = billing.subscriptionStatus === "active" || billing.subscriptionStatus === "cancellation_scheduled";
  let canBuyPlans = false, canBuyCredits = false;
  if (!active) {
    const catalog = await getBillingCatalog();
    if (catalog.monthly.length || catalog.packages.length) {
      const { availability } = await getMercadoPagoCheckout(catalog.mode);
      canBuyPlans = catalog.monthly.length > 0 && availability.monthly;
      canBuyCredits = catalog.packages.length > 0 && availability.package;
    }
  }
  const expiry = billing.subscription?.expiresAt;
  return (
    <AppThemeBoundary><ProfileProvider role="organizer" subjectId={String(scope.userId)} linked={user?.login ? await hasLinkedProfile("organizer", user.login) : false}>
    <OrganizerDashboardShell organization={organization?.name ?? "Organização"} availableCredits={billing.availableCredits} profile={{name:user?.name ?? "Organizador", email:user?.login ?? "", picture:await resolveProfilePicture("organizer",user)}} activePlan={active ? billing.subscription?.planName ?? null : null} planValidity={active && expiry ? formatDateTimeInTimeZone(expiry).replace(", ", " às ") : null} canBuyPlans={canBuyPlans} canBuyCredits={canBuyCredits} ticketingEnabled={ticketing === "true"} canReceive={Boolean(owner)}>
      <BillingLiveRefresh key={String(scope.organizationId)} initialVersion={organizerBillingVersion(billing)} />
      <SubscriptionReminder hasCredits={billing.availableCredits > 0} organizationId={String(scope.organizationId)} planName={subscription?.planName ?? null} expiresAt={subscription?.expiresAt?.toISOString() ?? null} status={billing.subscriptionStatus} recurring={Boolean(subscription?.providerSubscriptionId) && billing.subscriptionStatus === "active"} />
      {children}
    </OrganizerDashboardShell></ProfileProvider></AppThemeBoundary>
  );
}

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<PageSpinner label="Carregando área do organizador" />}>
      <OrganizerShell>{children}</OrganizerShell>
    </Suspense>
  );
}
