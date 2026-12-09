import sharp from "sharp";
import { importSecurityModule } from "./security-module-vitest.mjs";

/** Real raster fixtures; no source transpilation or production-code evaluation. */
export async function imageFixture(format = "png", options = {}) {
  const source = sharp({ create: { width: 8, height: 5, channels: 4, background: { r: 90, g: 140, b: 190, alpha: 0.5 } } });
  const transformed = options.metadata ? source.withMetadata({ orientation: 6 }).withExifMerge({ IFD0: { Artist: "private-personal-metadata" } }) : source;
  return transformed[format]().toBuffer();
}

export async function uploadDependencies(options = {}) {
  const receipts = options.receipts ?? [];
  const deps = {
    "@/lib/mongodb": async () => {},
    "@/lib/admin-settings": { getCloudinaryCredentials: options.credentials ?? (async () => ({ cloudName: "fixture", apiKey: "fixture-key", apiSecret: "fixture-secret-only" })) },
    "@/models/ManagedImageDB": { create: async value => { receipts.push(value); } },
  };
  const uploader = await importSecurityModule("lib/event-image-upload.ts", deps);
  return { uploader, receipts, dependencies: deps };
}

export function successfulImageProvider(calls = []) {
  return async (url, options) => {
    calls.push({ url, options });
    const form = options.body, file = form.get("file");
    const publicId = form.get("folder") + "/" + form.get("public_id");
    const format = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
    return Response.json({ resource_type: "image", public_id: publicId, format, bytes: file.size, secure_url: "https://res.cloudinary.com/fixture/image/upload/v123/" + publicId + "." + format });
  };
}
