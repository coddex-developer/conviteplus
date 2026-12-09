import { afterEach, test, vi } from "vitest";
import assert from "node:assert/strict";
import QRCode from "qrcode";
import { createTicketQrDecoder } from "@/components/organizer/ticket-qr-decoder";

const workers = [];
class WorkerFixture {
  constructor(url, options) { this.url = url; this.options = options; this.terminated = false; workers.push(this); }
  postMessage(message, transfer) { this.message = message; this.transfer = transfer; }
  terminate() { this.terminated = true; }
}
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); workers.length = 0; });

test("camera decoding transfers one bounded frame, ignores stale replies and releases its worker", async () => {
  vi.stubGlobal("Worker", WorkerFixture);
  const decoder = createTicketQrDecoder(), worker = workers[0];
  const data = new Uint8ClampedArray(24); data.fill(123);
  const pending = decoder.read({ width: 2, height: 2, data: data.subarray(4, 20) });
  assert.equal(worker.options.type, "module");
  assert.equal(worker.message.pixels.byteLength, 16); assert.deepEqual(worker.transfer, [worker.message.pixels]);
  await assert.rejects(decoder.read({ width: 1, height: 1, data: new Uint8ClampedArray(4) }));
  worker.onmessage({ data: { id: worker.message.id - 1, value: "stale" } });
  worker.onmessage({ data: { id: worker.message.id, value: "current" } });
  assert.equal(await pending, "current");
  decoder.close(); assert.equal(worker.terminated, true);
  await assert.rejects(decoder.read({ width: 1, height: 1, data: new Uint8ClampedArray(4) }));
});

test("unresponsive or failed decoding rejects instead of authorizing entry", async () => {
  vi.useFakeTimers(); vi.stubGlobal("Worker", WorkerFixture);
  const decoder = createTicketQrDecoder(), worker = workers[0];
  const result = assert.rejects(decoder.read({ width: 1, height: 1, data: new Uint8ClampedArray(4) }));
  await vi.advanceTimersByTimeAsync(5000); await result;
  const error = assert.rejects(decoder.read({ width: 1, height: 1, data: new Uint8ClampedArray(4) }));
  worker.onmessage({ data: { id: worker.message.id, error: true } }); await error;
  decoder.close(); assert.equal(worker.terminated, true);
});

test("the real jsQR worker decodes private-port frames and rejects cross-context or malformed messages", async () => {
  const messages = [], scope = { onmessage: null, postMessage: message => messages.push(message) };
  vi.stubGlobal("self", scope);
  await import("@/components/organizer/ticket-qr-worker");
  const value = "CP1_" + "a".repeat(38) + "A", matrix = QRCode.create(value, { errorCorrectionLevel: "M" }).modules;
  const cell = 6, margin = 4, width = (matrix.size + margin * 2) * cell, pixels = new Uint8ClampedArray(width * width * 4);
  for (let y = 0; y < width; y++) for (let x = 0; x < width; x++) {
    const row = Math.floor(y / cell) - margin, col = Math.floor(x / cell) - margin;
    const black = row >= 0 && col >= 0 && row < matrix.size && col < matrix.size && matrix.get(row, col);
    const offset = (y * width + x) * 4; pixels[offset] = pixels[offset + 1] = pixels[offset + 2] = black ? 0 : 255; pixels[offset + 3] = 255;
  }
  const data = { id: 1, width, height: width, pixels: pixels.buffer };
  scope.onmessage({ origin: "https://untrusted.example", source: null, data });
  scope.onmessage({ origin: "", source: {}, data });
  scope.onmessage({ origin: "", source: null, data: null });
  assert.deepEqual(messages, []);
  scope.onmessage({ origin: "", source: null, data });
  assert.deepEqual(messages[0], { id: 1, value });
  scope.onmessage({ origin: "", source: null, data: { id: 2, width: 961, height: 1, pixels: new ArrayBuffer(961 * 4) } });
  assert.deepEqual(messages[1], { id: 2, error: true });
});
