import type { MetadataRoute } from "next";
import { publicSiteOrigin } from "@/lib/public-site-seo";

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = publicSiteOrigin();
  return origin ? ["/", "/ajuda"].map(path => ({ url: origin + path })) : [];
}
