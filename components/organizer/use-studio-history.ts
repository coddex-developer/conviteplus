"use client";

import { useRef, useState } from "react";
import type { StudioDraft } from "@/lib/studio-draft-types";

export function useStudioHistory() {
  const past = useRef<StudioDraft[]>([]), future = useRef<StudioDraft[]>([]);
  const last = useRef({ key: "", at: 0 });
  const [availability, setAvailability] = useState({ canUndo: false, canRedo: false });
  function refresh() { setAvailability({ canUndo: past.current.length > 0, canRedo: future.current.length > 0 }); }
  return {
    ...availability,
    remember(value: StudioDraft, fields: Partial<StudioDraft>) {
      const changed = (Object.keys(fields) as (keyof StudioDraft)[]).filter(key => JSON.stringify(value[key]) !== JSON.stringify(fields[key]));
      if (!changed.length) return;
      const paths = changed.flatMap(key => key === "design" && fields.design
        ? (Object.keys(fields.design) as (keyof StudioDraft["design"])[]).filter(name => JSON.stringify(value.design[name]) !== JSON.stringify(fields.design?.[name])).map(name => `design.${name}`)
        : [key]);
      const key = paths.sort().join(","), now = Date.now();
      if (last.current.key !== key || now - last.current.at > 650 || !past.current.length) {
        past.current = [...past.current.slice(-29), value];
      }
      last.current = { key, at: now }; future.current = []; refresh();
    },
    undo(value: StudioDraft) {
      const previous = past.current.pop(); if (!previous) return value;
      future.current.push(value); last.current.key = ""; refresh(); return previous;
    },
    redo(value: StudioDraft) {
      const next = future.current.pop(); if (!next) return value;
      past.current.push(value); last.current.key = ""; refresh(); return next;
    },
    reset() { past.current = []; future.current = []; last.current.key = ""; refresh(); },
  };
}
