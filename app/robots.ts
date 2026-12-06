import type { MetadataRoute } from "next";

import { publicSiteOrigin } from "@/lib/public-site-seo";

export default function robots(): MetadataRoute.Robots {
  const origin = publicSiteOrigin();
  return {
    ...(origin ? { sitemap: origin + "/sitemap.xml" } : {}),
    rules: { userAgent: "*", allow: "/", disallow: ["/convite/", "/e/", "/api/", "/admin", "/organizador", "/convidado", "/marketing-teste/"] },
  };
}
