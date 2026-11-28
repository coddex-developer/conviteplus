import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  redirects() {
    return [
      ["/login", "/admin/entrar"],
      ["/dashboard", "/admin"],
      ["/dashboard/settings/cloudinary", "/admin/configuracoes/integracoes"],
      ["/dashboard/settings", "/admin/configuracoes"],
      ["/admin/perfil", "/admin/configuracoes?tab=profile"],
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
      {
        source: "/convite/:path*",
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
    ];
  },
  images: {
    remotePatterns: [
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
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
