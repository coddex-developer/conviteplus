"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { FinancialMfaPanel } from "./financial-mfa-panel";
import { withFinancialConfirmation } from "./financial-mfa-request";

export function useOrganizerFinancialRequest() {
  const [open, setOpen] = useState(false);
  const resolve = useRef<((verified: boolean) => void) | null>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  useEffect(() => () => { resolve.current?.(false); resolve.current = null; }, []);
  const finish = useCallback((verified: boolean) => {
    const pending = resolve.current; resolve.current = null;
    setOpen(false); pending?.(verified);
  }, []);
  const request = useCallback((send: () => Promise<Response>) => {
    // Remember the initiating control before its pending state disables it.
    const origin = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return withFinancialConfirmation(send, () => {
      if (resolve.current) return Promise.resolve(false);
      returnFocus.current = origin;
      return new Promise<boolean>(done => { resolve.current = done; setOpen(true); });
    });
  }, []);
  const dialog = <Dialog open={open} onOpenChange={next => { if (!next) finish(false); }}>
    <DialogContent finalFocus={() => returnFocus.current?.isConnected ? returnFocus.current : null} className="sm:max-w-xl">
      <DialogHeader><DialogTitle>Confirme que é você</DialogTitle><DialogDescription>Uma confirmação adicional protege esta ação financeira.</DialogDescription></DialogHeader>
      {open && <FinancialMfaPanel focusCode onVerifiedAction={() => finish(true)} />}
      <Button type="button" variant="ghost" onClick={() => finish(false)}>Voltar sem continuar</Button>
    </DialogContent>
  </Dialog>;
  return { request, dialog };
}
