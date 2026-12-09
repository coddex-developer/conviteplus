import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/", name: "ConvitePlus", short_name: "ConvitePlus",
    description: "Seus convites, eventos e notificações em um só lugar.",
    start_url: "/", scope: "/", display: "standalone", lang: "pt-BR",
    background_color: "#ffffff", theme_color: "#315bb1",
    icons: [
      { src: "/icons/notification-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/notification-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    ],
  };
}
