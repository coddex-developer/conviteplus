import { Suspense } from "react";
import { RestrictedAccountPage } from "@/components/support/restricted-account-page";
import { PageSpinner } from "@/components/ui/page-spinner";

export const metadata = { title: "Acesso suspenso | ConvitePlus", robots: { index: false, follow: false } };
export default function Page() {
  return <Suspense fallback={<PageSpinner label="Carregando conta" />}><RestrictedAccountPage role="organizer" /></Suspense>;
}
