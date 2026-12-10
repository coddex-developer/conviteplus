import { Creepster, Knewave } from "next/font/google";

// Opt-in font classes for the two new themes; existing invitations retain their font variables.
const boteco = Knewave({ subsets: ["latin"], weight: "400", variable: "--cp-boteco-font", display: "swap", preload: false });
const halloween = Creepster({ subsets: ["latin"], weight: "400", variable: "--cp-halloween-font", display: "swap", preload: false });
export const themedInvitationFonts = [boteco.variable, halloween.variable].join(" ");
