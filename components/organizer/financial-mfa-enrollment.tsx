"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { ControlInput } from "@/components/ui/controls";

export type FinancialMfaEnrollment = {
  secret: string;
  otpauthUri: string;
  recoveryCodes: string[];
  expiresAt: string;
};

export function FinancialMfaEnrollmentDetails({ enrollment, saved, onSavedAction, disabled }: {
  enrollment: FinancialMfaEnrollment;
  saved: boolean;
  onSavedAction: (saved: boolean) => void;
  disabled: boolean;
}) {
  const [qrCode, setQrCode] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    import("qrcode").then(({ default: QRCode }) => QRCode.toDataURL(enrollment.otpauthUri, { width: 220, margin: 2 }))
      .then(value => { if (active) setQrCode(value); }).catch(() => { /* The manual key remains available. */ });
    return () => { active = false; };
  }, [enrollment]);

  function saveCodes() {
    const file = new Blob(["ConvitePlus — códigos de recuperação\nGuarde em um local privado. Cada código só pode ser usado uma vez para configurar um novo autenticador, após entrar novamente na sua conta.\n\n" + enrollment.recoveryCodes.join("\n") + "\n"], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(file), link = document.createElement("a");
    link.href = url; link.download = "conviteplus-codigos-de-recuperacao.txt"; link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <div className="space-y-4 rounded-app-xl border border-app-line bg-app-surface-muted p-4">
    <p className="text-sm">No seu aplicativo de autenticação, adicione uma conta e leia este QR code ou informe a chave abaixo.</p>
    {qrCode && <Image unoptimized src={qrCode} alt="QR code para configurar seu autenticador" width={220} height={220} className="mx-auto max-w-full rounded-app-md" />}
    <label className="block space-y-1 text-sm font-medium">Chave de configuração
      <ControlInput readOnly value={enrollment.secret} autoComplete="off" spellCheck={false} className="w-full rounded-app-md border border-app-line bg-app-surface p-3 font-mono text-sm" />
    </label>
    <h3 className="font-semibold">Guarde seus códigos de recuperação</h3>
    <p className="text-sm text-app-ink-muted">Eles permitem configurar outro aplicativo se você perder o acesso ao atual. Cada código só pode ser usado uma vez e esta lista não será exibida novamente.</p>
    <ul aria-label="Códigos de recuperação" className="grid gap-2 text-xs sm:grid-cols-2">
      {enrollment.recoveryCodes.map(code => <li key={code}><code className="break-all select-all">{code}</code></li>)}
    </ul>
    <Button type="button" variant="outline" disabled={disabled} onClick={saveCodes}>Salvar códigos de recuperação</Button>
    <label className="flex items-start gap-2 text-sm">
      <ControlInput type="checkbox" required checked={saved} disabled={disabled} onChange={event => onSavedAction(event.target.checked)} className="mt-0.5 size-4" />
      Guardei os códigos em um local privado.
    </label>
  </div>;
}
