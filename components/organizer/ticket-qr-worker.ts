import decode from "jsqr";

type Frame = { id: number; width: number; height: number; pixels: ArrayBuffer };
const scope = self as unknown as { onmessage: ((event: MessageEvent<Frame>) => void) | null; postMessage: (message: unknown) => void };
scope.onmessage = event => {
  // Dedicated Worker messages use its private MessagePort: origin is empty and
  // source is null. Reject cross-document messages before reading their payload.
  if (event.origin !== "" || event.source !== null) return;
  const data = event.data;
  if (!data || typeof data !== "object") return;
  const { id, width, height, pixels } = data;
  if (!Number.isSafeInteger(id) || !Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1 || width > 960 || height > 960 || !(pixels instanceof ArrayBuffer) || pixels.byteLength !== width * height * 4) {
    scope.postMessage({ id, error: true }); return;
  }
  try {
    const result = decode(new Uint8ClampedArray(pixels), width, height, { inversionAttempts: "attemptBoth" });
    scope.postMessage({ id, value: result?.data ?? null });
  } catch { scope.postMessage({ id, error: true }); }
};
