import { readBoundedJson } from "@/shared/http/route.mjs";

export async function readSmallJson(request: Request, maxBytes = 2048): Promise<unknown> {
  try {
    return await readBoundedJson(request, maxBytes);
  } catch {
    return null;
  }
}
