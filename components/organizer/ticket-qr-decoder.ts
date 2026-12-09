/** One bounded frame at a time; pixels stay on the device and never reach a server. */
export function createTicketQrDecoder() {
  const worker = new Worker(new URL("./ticket-qr-worker.ts", import.meta.url), { type: "module" });
  let sequence = 0, closed = false;
  let pending: { id: number; resolve: (value: string | null) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> } | null = null;
  const fail = () => {
    if (pending) { clearTimeout(pending.timer); pending.reject(new Error("Leitura da câmera indisponível. Use o código manual.")); pending = null; }
  };
  worker.onerror = fail;
  worker.onmessage = ({ data }: MessageEvent<{ id?: number; value?: unknown; error?: boolean }>) => {
    if (!pending || data?.id !== pending.id) return;
    if (data.error || data.value !== null && typeof data.value !== "string") { fail(); return; }
    clearTimeout(pending.timer); pending.resolve(data.value as string | null); pending = null;
  };
  return {
    read(frame: ImageData): Promise<string | null> {
      if (closed || pending) return Promise.reject(new Error("Leitura indisponível."));
      return new Promise((resolve, reject) => {
        const id = ++sequence;
        pending = { id, resolve, reject, timer: setTimeout(fail, 5000) };
        const pixels = frame.data.buffer.slice(frame.data.byteOffset, frame.data.byteOffset + frame.data.byteLength) as ArrayBuffer;
        try { worker.postMessage({ id, width: frame.width, height: frame.height, pixels }, [pixels]); }
        catch { fail(); }
      });
    },
    close() { closed = true; fail(); worker.terminate(); },
  };
}
