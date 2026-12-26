import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kharcha.exe - Why did your electricity bill change?",
  description: "Compare two electricity bills, confirm the numbers, see why the bill changed and find one way to save.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#fbf6ea",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased">
        <div className="min-h-screen pb-10 pt-4 sm:pt-8">{children}</div>
      </body>
    </html>
  );
}
