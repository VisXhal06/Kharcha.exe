import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Funnel_Display, Funnel_Sans, Noto_Sans_Bengali, Noto_Sans_Devanagari, Noto_Sans_Gujarati, Noto_Sans_Gurmukhi, Noto_Sans_Kannada, Noto_Sans_Malayalam, Noto_Sans_Oriya, Noto_Sans_Tamil, Noto_Sans_Telugu } from "next/font/google";
import "./globals.css";

const funnelSans = Funnel_Sans({
  subsets: ["latin", "latin-ext"],
  variable: "--font-funnel-sans",
  display: "swap",
});

const funnelDisplay = Funnel_Display({
  subsets: ["latin", "latin-ext"],
  variable: "--font-funnel-display",
  display: "swap",
});

const notoGujarati = Noto_Sans_Gujarati({
  subsets: ["gujarati", "latin"],
  variable: "--font-noto-gujarati",
  display: "swap",
  preload: false,
});

const notoDevanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari", "latin"],
  variable: "--font-noto-devanagari",
  display: "swap",
  preload: false,
});

const notoBengali = Noto_Sans_Bengali({
  subsets: ["bengali", "latin"],
  variable: "--font-noto-bengali",
  display: "swap",
  preload: false,
});

const notoGurmukhi = Noto_Sans_Gurmukhi({
  subsets: ["gurmukhi", "latin"],
  variable: "--font-noto-gurmukhi",
  display: "swap",
  preload: false,
});

const notoKannada = Noto_Sans_Kannada({
  subsets: ["kannada", "latin"],
  variable: "--font-noto-kannada",
  display: "swap",
  preload: false,
});

const notoMalayalam = Noto_Sans_Malayalam({
  subsets: ["malayalam", "latin"],
  variable: "--font-noto-malayalam",
  display: "swap",
  preload: false,
});

const notoOriya = Noto_Sans_Oriya({
  subsets: ["oriya", "latin"],
  variable: "--font-noto-oriya",
  display: "swap",
  preload: false,
});

const notoTamil = Noto_Sans_Tamil({
  subsets: ["tamil", "latin"],
  variable: "--font-noto-tamil",
  display: "swap",
  preload: false,
});

const notoTelugu = Noto_Sans_Telugu({
  subsets: ["telugu", "latin"],
  variable: "--font-noto-telugu",
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  title: "Kharcha.exe - Why did your electricity bill change?",
  description: "Compare two electricity bills, confirm the numbers, see why the bill changed and find one way to save.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#eef3f1",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${funnelSans.variable} ${funnelDisplay.variable} ${notoGujarati.variable} ${notoDevanagari.variable} ${notoBengali.variable} ${notoGurmukhi.variable} ${notoKannada.variable} ${notoMalayalam.variable} ${notoOriya.variable} ${notoTamil.variable} ${notoTelugu.variable}`}
    >
      <body className="antialiased">
        <div className="min-h-screen">{children}</div>
      </body>
    </html>
  );
}
