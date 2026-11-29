"use client";

import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="rounded-app-xl border border-app-line bg-app-surface p-6">
      <h1 className="font-heading text-xl font-semibold">Não foi possível carregar esta página</h1>
      <Button className="mt-4" type="button" onClick={reset}>Tentar novamente</Button>
    </div>
  );
}
