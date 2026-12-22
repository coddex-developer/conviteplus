import type { Metadata } from "next";
import { Geist_Mono, Outfit, Montserrat } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";
import { GlobalToaster } from "@/components/ui/sonner";
import { PwaRegistration } from "@/components/pwa-registration";

const montserratHeading = Montserrat({subsets:['latin'],variable:'--font-heading'});

const outfit = Outfit({subsets:['latin'],variable:'--font-sans'});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Metadados globais de identidade visual e SEO.
export const metadata: Metadata = {
  icons: {
    icon: '/api/public/brand-logo?variant=icon&v=2',
    apple: '/api/public/brand-logo?variant=icon&v=2',
    shortcut: '/api/public/brand-logo?variant=icon&v=2'
  },
  appleWebApp: { capable: true, title: "ConvitePlus", statusBarStyle: "default" },
  title: "ConvitePlus | Eventos para celebrar",
  description: "Descubra eventos especiais e celebre cada momento com a ConvitePlus.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      className={cn("h-full", "antialiased", geistMono.variable, "font-sans", outfit.variable, montserratHeading.variable)}
    >
      <body className="min-h-full flex flex-col">
        {children}
        <PwaRegistration/>
        <GlobalToaster/>
      </body>
    </html>
  );
}
