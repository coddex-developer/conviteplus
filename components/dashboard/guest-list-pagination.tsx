"use client";

import { Button } from "@/components/ui/button";

const PAGE_SIZE = 10;

export function GuestListPagination({
  page,
  totalPages,
  total,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  total: number;
  onPageChange: (page: number) => void;
}) {
  if (totalPages <= 1) return null;

  const firstItem = (page - 1) * PAGE_SIZE + 1;
  const lastItem = Math.min(page * PAGE_SIZE, total);

  return (
    <nav
      aria-label="Paginação da lista de convidados"
      className="flex flex-col gap-3 border-t border-border/70 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6"
    >
      <p className="text-xs text-muted-foreground">
        Exibindo {firstItem}–{lastItem} de {total}
      </p>
      <div className="flex items-center justify-between gap-2 sm:justify-end">
        <Button
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          size="sm"
          variant="outline"
        >
          Anterior
        </Button>
        <span aria-live="polite" className="min-w-20 text-center text-xs text-muted-foreground">
          Página {page} de {totalPages}
        </span>
        <Button
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          size="sm"
          variant="outline"
        >
          Próxima
        </Button>
      </div>
    </nav>
  );
}
