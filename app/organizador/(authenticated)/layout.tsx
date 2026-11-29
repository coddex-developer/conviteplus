import { Suspense, type ReactNode } from "react";
import { OrganizerHeader } from "@/components/organizer/organizer-header";
import { requireOrganizerPage } from "@/lib/organizer-page";
import OrganizationDB from "@/models/OrganizationDB";

export const metadata = { title: "ConvitePlus | Organizador" };

async function OrganizerShell({ children }: { children: ReactNode }) {
  const scope = await requireOrganizerPage();
  const organization = await OrganizationDB.findById(scope.organizationId).select("name").lean();

  return (
    <div className="app-scope min-h-dvh bg-app-canvas text-app-ink lg:flex">
      <OrganizerHeader organization={organization?.name ?? "Organização"} />
      <main id="main-content" className="mx-auto min-w-0 flex-1 px-4 py-6 sm:px-6 sm:py-9 lg:max-w-none lg:px-8 print:py-0">
        {children}
      </main>
    </div>
  );
}

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<p className="p-6 text-sm" role="status">Carregando sua área…</p>}>
      <OrganizerShell>{children}</OrganizerShell>
    </Suspense>
  );
}
