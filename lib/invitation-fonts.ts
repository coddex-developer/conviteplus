import { Cormorant_Garamond, Dancing_Script, Geist, Lora, Playfair_Display } from "next/font/google";

// Keep the exact families, subsets, weights and variables used by saved designs.
// This module is imported only by invitation renderers and the studio font picker.
const playfair = Playfair_Display({ subsets: ["latin"], variable: "--font-invite-playfair", display: "swap" });
const cormorant = Cormorant_Garamond({ subsets: ["latin"], weight: ["400", "600"], variable: "--font-invite-cormorant", display: "swap" });
const dancing = Dancing_Script({ subsets: ["latin"], variable: "--font-invite-dancing", display: "swap" });
const lora = Lora({ subsets: ["latin"], variable: "--font-invite-lora", display: "swap" });
const geist = Geist({ subsets: ["latin"], variable: "--font-geist-sans", display: "swap" });

export const invitationFontVariables = [playfair.variable, cormorant.variable, dancing.variable, lora.variable, geist.variable].join(" ");
