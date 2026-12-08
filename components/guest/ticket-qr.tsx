import { ticketQr } from "@/lib/ticketing/qr";
export default function TicketQr({ token }: { token: string }) {
  const matrix = ticketQr(token);
  const path = matrix.flatMap((row, y) => row.map((dark, x) => dark ? `M${x + 4} ${y + 4}h1v1h-1z` : "")).join("");
  return <svg role="img" aria-label="QR Code do ingresso" viewBox="0 0 37 37" shapeRendering="crispEdges" className="mx-auto my-3 w-full max-w-56 rounded-lg bg-white"><rect width="37" height="37" fill="white" /><path d={path} fill="black" /></svg>;
}
