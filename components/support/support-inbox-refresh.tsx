"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { useSupportUpdates } from "@/components/support/use-support-updates";
import type { SupportRole } from "@/lib/support-display";

export function SupportInboxRefresh({ role }: { role: SupportRole }) {
  const router = useRouter();
  const refresh = useCallback(() => { router.refresh(); }, [router]);
  useSupportUpdates(role, refresh, 15_000);
  return null;
}
