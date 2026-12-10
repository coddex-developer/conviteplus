import { validateImageFile } from "@/components/ui/foundation/image-file";

const MAX_CROP_BYTES = 20 * 1024 * 1024;
const invalid = () => new Error("Selecione uma imagem JPG, PNG ou WebP para recortar.");

/** Only a decoder source is returned; this URL must never be rendered as markup. */
export async function prepareStudioCropSource(input: File | string): Promise<{ url: string; release: () => void }> {
  let file: File;
  if (typeof input === "string") {
    // Exact, bundled first-party illustration only; arbitrary SVG sources remain blocked.
    if (input === "/invite-assets/natal.svg") return { url: input, release: () => {} };
    if (input.startsWith("data:")) {
      if (input.length > Math.ceil(MAX_CROP_BYTES * 4 / 3) + 64) throw invalid();
      const data = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(input);
      if (!data) throw invalid();
      let bytes: Uint8Array<ArrayBuffer>;
      try { bytes = Uint8Array.from(atob(data[2]), character => character.charCodeAt(0)); } catch { throw invalid(); }
      file = new File([bytes], "recorte", { type: "image/" + data[1] });
    } else {
      if (!input || input.length > 4096 || input.trim() !== input || /[\u0000-\u001f\u007f\\]/.test(input)) throw invalid();
      const local = /^\/(?!\/)/.test(input);
      let url: URL;
      try { url = local ? new URL(input, "https://local.invalid") : new URL(input); } catch { throw invalid(); }
      if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw invalid();
      let path: string;
      try { path = decodeURIComponent(url.pathname); } catch { throw invalid(); }
      if (/\.(?:svgz?|html?|xml)$/i.test(path) || /(?:\/|,)(?:f_(?:svg|svgz|html|pdf|eps|ps|raw)|[lu]_fetch:)/i.test(path)) throw invalid();
      for (const key of ["fm", "format", "f"]) if (/^(?:svgz?|html?|xml)$/i.test(url.searchParams.get(key) ?? "")) throw invalid();
      return { url: local ? url.pathname + url.search + url.hash : url.href, release: () => {} };
    }
  } else file = input;
  if (await validateImageFile(file, MAX_CROP_BYTES)) throw invalid();
  const url = URL.createObjectURL(file);
  return { url, release: () => URL.revokeObjectURL(url) };
}
