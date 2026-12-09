"use client"

import * as React from "react"
import { AppThemePortal } from "./app-theme"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { X } from "lucide-react"
import { InvitationIcon, useInvitationIcons } from "./invitation-icons"

function Dialog({ ...props }: DialogPrimitive.Root.Props) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />
}

function DialogTrigger({ ...props }: DialogPrimitive.Trigger.Props) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogPortal({ ...props }: DialogPrimitive.Portal.Props) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props}><AppThemePortal>{props.children}</AppThemePortal></DialogPrimitive.Portal>
}

function DialogClose({ ...props }: DialogPrimitive.Close.Props) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

function DialogOverlay({
  className,
  ...props
}: DialogPrimitive.Backdrop.Props) {
  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      className={cn(
        "fixed inset-0 isolate z-50 bg-app-ink/30 duration-150 supports-backdrop-filter:backdrop-blur-[2px] data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0",
        className
      )}
      {...props}
    />
  )
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  viewportClassName,
  ...props
}: DialogPrimitive.Popup.Props & {
  showCloseButton?: boolean
  /** Opt-in viewport wrapper: caller controls alignment without fixed-position translations. */
  viewportClassName?: string
}) {
  const preserveInvitationIcon = useInvitationIcons()
  const centered = typeof className === "string" && /(?:^|\s)(?:studio-[\w-]+-dialog|gift-editor-dialog)(?:\s|$)/.test(className)
  const popup = (
      <DialogPrimitive.Popup
        data-slot="dialog-content"
        className={cn(
          viewportClassName ? "relative grid min-w-0 max-h-full w-full gap-5 overflow-y-auto rounded-app-xl border border-app-line bg-app-surface p-5 text-sm text-app-ink shadow-app-lg outline-none" : centered ? "cp-dialog-panel grid max-h-full w-full gap-5 overflow-y-auto rounded-[1.5rem] border border-app-line bg-app-surface p-5 text-sm text-app-ink shadow-app-lg outline-none sm:max-w-lg" : "fixed top-1/2 left-1/2 z-50 grid max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-5 overflow-y-auto rounded-[1.75rem] border border-app-line bg-app-surface p-5 text-sm text-app-ink shadow-app-lg duration-150 outline-none sm:max-w-lg data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
          className
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            render={
              <Button
                variant="ghost"
                className="absolute top-3 right-3"
                size="icon-sm"
              />
            }
          >
            {preserveInvitationIcon ? <InvitationIcon name="close" /> : <X strokeWidth={2} aria-hidden="true" />}
            <span className="sr-only">Close</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Popup>
  )
  return <DialogPortal><DialogOverlay />{viewportClassName ? <div className={viewportClassName}>{popup}</div> : centered ? <div className="cp-dialog-center">{popup}</div> : popup}</DialogPortal>
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex flex-col gap-2", className)}
      {...props}
    />
  )
}

function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean
}) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "-mx-5 -mb-5 flex flex-col-reverse gap-2 rounded-b-app-xl border-t border-app-line bg-app-surface-muted/60 p-5 sm:flex-row sm:justify-end",
        className
      )}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogPrimitive.Close render={<Button variant="outline" />}>
          Close
        </DialogPrimitive.Close>
      )}
    </div>
  )
}

function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn(
        "font-heading text-lg leading-tight font-semibold tracking-tight text-app-ink",
        className
      )}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: DialogPrimitive.Description.Props) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn(
        "text-sm text-app-ink-muted *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-app-ink",
        className
      )}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
}
