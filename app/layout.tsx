import type { Metadata } from "next";
import { Geist, Geist_Mono, Outfit, Montserrat, Playfair_Display, Cormorant_Garamond, Dancing_Script, Lora } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";
import { Toaster } from "@/components/ui/sonner";

const invitePlayfair = Playfair_Display({ subsets: ["latin"], variable: "--font-invite-playfair", display: "swap" });
const inviteCormorant = Cormorant_Garamond({ subsets: ["latin"], weight: ["400", "600"], variable: "--font-invite-cormorant", display: "swap" });
const inviteDancing = Dancing_Script({ subsets: ["latin"], variable: "--font-invite-dancing", display: "swap" });
const inviteLora = Lora({ subsets: ["latin"], variable: "--font-invite-lora", display: "swap" });

const montserratHeading = Montserrat({subsets:['latin'],variable:'--font-heading'});

const outfit = Outfit({subsets:['latin'],variable:'--font-sans'});

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Metadados globais de identidade visual e SEO.
export const metadata: Metadata = {
  icons: {
    icon: '/api/public/brand-logo?variant=icon',
    apple: '/api/public/brand-logo?variant=icon',
    shortcut: '/api/public/brand-logo?variant=icon'
  },
  title: "ConvitePlus | Eventos para celebrar",
  description: "Descubra eventos especiais e celebre cada momento com a ConvitePlus.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      className={cn("h-full", "antialiased", geistSans.variable, geistMono.variable, "font-sans", outfit.variable, montserratHeading.variable, invitePlayfair.variable, inviteCormorant.variable, inviteDancing.variable, inviteLora.variable)}
    >
      <body className="min-h-full flex flex-col">
        {children}
        <Toaster position="top-right" richColors />
      </body>
    </html>
  );
}
