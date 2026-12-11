import type { NextConfig } from "next";
import { contentSecurityPolicy, globalSecurityHeaders } from "./lib/security-headers";

const nextConfig: NextConfig = {
  // Legacy logo URLs, including links already embedded in emails, resolve to the current brand.
  rewrites() {
    return { beforeFiles: [
      { source: "/images/logo.png", destination: "/api/public/brand-logo" },
      { source: "/images/logoIcon.png", destination: "/api/public/brand-logo?variant=icon" },
      { source: "/images/logoIcon.ico", destination: "/api/public/brand-logo?variant=icon" },
      { source: "/favicon.ico", destination: "/api/public/brand-logo?variant=icon" },
    ], afterFiles: [], fallback: [] };
  },
  outputFileTracingIncludes: { "/api/public/brand-logo": ["./public/images/logo.png", "./public/images/logoIcon.png"], "/api/admin/branding": ["./public/images/logo.png"] },
  redirects() {
    return [
      ["/login", "/admin/entrar"],
      ["/dashboard", "/admin"],
      ["/dashboard/settings/cloudinary", "/admin/configuracoes/integracoes"],
      ["/dashboard/settings", "/admin/configuracoes"],
      ["/admin/perfil", "/admin/configuracoes/perfil"],
      ["/admin/configuracoes/funcionalidades", "/admin/configuracoes"],
      ["/dashboard/notifications/email", "/admin/notificacoes/emails"],
      ["/dashboard/notifications/:type/:id", "/admin/notificacoes/historico/:type/:id"],
      ["/dashboard/notifications", "/admin/notificacoes"],
      ["/dashboard/events/:id/print", "/admin/eventos/:id/imprimir"],
      ["/dashboard/events/:path*", "/admin/eventos/:path*"],
      ["/guest/dashboard", "/convidado"],
      ["/guest/events/:id", "/convidado/convites/:id"],
      ["/guest/login/:path*", "/convidado/entrar/:path*"],
      ["/event/:id", "/e/:id"],
      ["/evento/:id", "/e/:id"],
    ].map(([source, destination]) => ({ source, destination, permanent: false }));
  },
  headers() {
    return [
      { source: "/:path*", headers: globalSecurityHeaders(process.env.NODE_ENV === "production") },
      { source: "/notification-sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }, { key: "Service-Worker-Allowed", value: "/" }, { key: "Content-Type", value: "application/javascript; charset=utf-8" }] },
      { source: "/studio-preview", headers: [{ key: "Content-Security-Policy", value: contentSecurityPolicy({ allowEmbedding: true }) }, { key: "X-Robots-Tag", value: "noindex, nofollow" }, { key: "Referrer-Policy", value: "no-referrer" }] },
      { source: "/convite/:path*", headers: [{ key: process.env.SECURITY_CSP_REPORT_ONLY === "true" ? "Content-Security-Policy-Report-Only" : "Content-Security-Policy", value: contentSecurityPolicy({ allowEmbedding: true }) }] },
      {source:"/portaria/:path*",headers:[{key:"X-Content-Type-Options",value:"nosniff"},{key:"Referrer-Policy",value:"no-referrer"},{key:"Permissions-Policy",value:"camera=(self), microphone=(), geolocation=()"}]},
      {source:"/organizador/eventos/:id/portaria",headers:[{key:"X-Content-Type-Options",value:"nosniff"},{key:"Referrer-Policy",value:"no-referrer"},{key:"Permissions-Policy",value:"camera=(self), microphone=(), geolocation=()"}]},
      {source:"/convidado/ingressos/:path*",headers:[{key:"X-Content-Type-Options",value:"nosniff"},{key:"Referrer-Policy",value:"no-referrer"},{key:"Content-Security-Policy",value:"frame-ancestors 'none'"}]},
      { source: "/marketing-teste/:path*", headers: [{ key: "Referrer-Policy", value: "no-referrer" }, { key: "Cache-Control", value: "private, no-store" }, { key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      {
        source: "/convite/:path*",
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
    ];
  },
  images: {
    qualities: [75, 90, 100],
    remotePatterns: [
      { protocol: "https", hostname: "upload.wikimedia.org", pathname: "/wikipedia/commons/c/cc/Google_Ads_icon.svg" },
      { protocol: "https", hostname: "upload.wikimedia.org", pathname: "/wikipedia/commons/0/05/Meta_Platforms_Inc._logo_*.svg" },
      {
        protocol: "https",
        hostname: "i.imgur.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "imgur.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "img.magnific.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "img.cdndsgni.com",
        pathname: "/**",
      },
    ],
  },
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      // Native CSS Module processing preserves scoped exports; only global CSS uses Tailwind.
      "*.css": {
        condition: { not: { path: /\.module\.css$/ } },
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
