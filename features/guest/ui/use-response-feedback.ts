"use client";
import { useEffect, useId, useRef, useState } from "react";

/** Focus is moved only after the person sends a response, never on initial page load. */
export function useResponseFeedback() {
  const id = useId(), errorRef = useRef<HTMLParagraphElement>(null), resultRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState(""), [saved, setSaved] = useState(0);
  useEffect(() => { if (error) errorRef.current?.focus({ preventScroll: true }); }, [error]);
  useEffect(() => { if (saved) resultRef.current?.focus({ preventScroll: true }); }, [saved]);
  return { id, errorRef, resultRef, error, setError, saved: () => { setError(""); setSaved(value => value + 1); } };
}
