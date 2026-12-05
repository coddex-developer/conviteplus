
"use client";


import { GuestAccountSettingsDialog, type GuestAccount } from "../guest-account-settings-dialog";

interface GuestSettingDialogProps {
  account: GuestAccount;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: (account: GuestAccount) => void;
}

export default function GuestSettingDialog({
  account,
  open,
  onOpenChange,
  onSaved,
}: GuestSettingDialogProps) {
  return (
    <GuestAccountSettingsDialog
      account={account}
      key={JSON.stringify([account.name, account.phone, account.email, account.emailVerified, account.emailNotificationsEnabled])}
      open={open}
      onOpenChange={onOpenChange}
      onSaved={onSaved}
    />
  );
}
