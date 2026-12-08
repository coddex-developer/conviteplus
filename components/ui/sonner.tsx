"use client"

import { usePathname } from "next/navigation"
import { Suspense } from "react"
import { Toaster as Sonner, type ToasterProps } from "sonner"
import { CircleCheck, Info, TriangleAlert, CircleX, LoaderCircle } from "lucide-react"
import { InvitationIcon } from "./invitation-icons"

const Toaster = ({ preserveInvitationIcons = false, ...props }: ToasterProps & { preserveInvitationIcons?: boolean }) => {
  return (
    <Sonner
      theme="light"
      className="toaster group"
      icons={{
        success: (
          preserveInvitationIcons ? <InvitationIcon name="success" className="size-4" /> : <CircleCheck className="size-4" aria-hidden="true" />
        ),
        info: (
          preserveInvitationIcons ? <InvitationIcon name="info" className="size-4" /> : <Info className="size-4" aria-hidden="true" />
        ),
        warning: (
          preserveInvitationIcons ? <InvitationIcon name="warning" className="size-4" /> : <TriangleAlert className="size-4" aria-hidden="true" />
        ),
        error: (
          preserveInvitationIcons ? <InvitationIcon name="error" className="size-4" /> : <CircleX className="size-4" aria-hidden="true" />
        ),
        loading: (
          preserveInvitationIcons ? <InvitationIcon name="loading" className="size-4 animate-spin" /> : <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
        ),
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: "cn-toast",
        },
      }}
      {...props}
    />
  )
}

function RouteToaster() {
  const path = usePathname();
  const authenticatedArea = path.startsWith("/admin") && path !== "/admin/entrar" || path.startsWith("/organizador") || path.startsWith("/convidado") && !path.startsWith("/convidado/entrar") && !path.startsWith("/convidado/codigo") && path !== "/convidado/ajuda";
  return authenticatedArea ? null : <Toaster preserveInvitationIcons={isInvitationRoute(path)} position="top-right" richColors/>;
}
function isInvitationRoute(path: string) { return /^\/(?:convite\/|e\/|convidado\/convites\/|dev\/invitation)/.test(path); }
function AppRouteToaster(props: ToasterProps) { const path = usePathname(); return <Toaster {...props} preserveInvitationIcons={isInvitationRoute(path)} />; }
function AppToaster(props: ToasterProps) { return <Suspense fallback={null}><AppRouteToaster {...props}/></Suspense>; }
function GlobalToaster() { return <Suspense fallback={null}><RouteToaster/></Suspense>; }
export { Toaster, AppToaster, GlobalToaster }
