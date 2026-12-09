import decode from "jsqr";

type Frame = { id: number; width: number; height: number; pixels: ArrayBuffer };
const scope = self as unknown as { onmessage: ((event: MessageEvent<Frame>) => void) | null; postMessage: (message: unknown) => void };
scope.onmessage = ({ data }) => {
  const { id, width, height, pixels } = data;
  if (!Number.isSafeInteger(id) || !Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1 || width > 960 || height > 960 || !(pixels instanceof ArrayBuffer) || pixels.byteLength !== width * height * 4) {
    scope.postMessage({ id, error: true }); return;
  }
  try {
    const result = decode(new Uint8ClampedArray(pixels), width, height, { inversionAttempts: "attemptBoth" });
    scope.postMessage({ id, value: result?.data ?? null });
  } catch { scope.postMessage({ id, error: true }); }
};
