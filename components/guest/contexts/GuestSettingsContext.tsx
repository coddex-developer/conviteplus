"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import GuestSettingDialog from "../GuestSettingDialog";
import type { GuestAccount } from "../guest-account-settings-dialog";

type GuestSettingsContextValue = {
  account: GuestAccount;
  setAccount: (account: GuestAccount) => void;
  openSettings: () => void;
};

const GuestSettingsContext = createContext<GuestSettingsContextValue | null>(null);

export function GuestSettingsProvider({
  account: initialAccount,
  children,
}: {
  account: GuestAccount;
  children: ReactNode;
}) {
  const [account, setAccount] = useState(initialAccount);
  const [open, setOpen] = useState(false);
  useEffect(()=>{
    let alive=true;
    const refresh=async()=>{try{const response=await fetch("/api/guest/auth/session",{cache:"no-store"});if(!response.ok)return;const data=await response.json() as {googlePicture?:string|null};if(alive)setAccount(current=>({...current,googlePicture:data.googlePicture??null}));}catch{}};
    window.addEventListener("focus",refresh);window.addEventListener("profile-picture-changed",refresh);
    return ()=>{alive=false;window.removeEventListener("focus",refresh);window.removeEventListener("profile-picture-changed",refresh);};
  },[]);

  return (
    <GuestSettingsContext.Provider value={{ account, setAccount, openSettings: () => setOpen(true) }}>
      {children}
      <GuestSettingDialog account={account} open={open} onOpenChange={setOpen} onSaved={setAccount} />
    </GuestSettingsContext.Provider>
  );
}

export function useGuestSettings() {
  const context = useContext(GuestSettingsContext);
  if (!context) {
    throw new Error("useGuestSettings deve ser utilizado dentro de GuestSettingsProvider");
  }
  return context;
}
