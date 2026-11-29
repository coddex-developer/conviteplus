"use client";

import { Button } from "@/components/ui/button";
export function PrintButton() {
  return <Button className="print:hidden" type="button" onClick={() => window.print()}>Imprimir página</Button>;
}
