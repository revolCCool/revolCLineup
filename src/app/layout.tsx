import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { DialogPolyfillInit } from "@/components/DialogPolyfillInit";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "CS2 Lineup Aggregator — Freeze-Time Fast Utility Clips",
  description:
    "Instant search, filters, and self-hosted looping MP4 clips for Counter-Strike 2 smokes, flashes, molotovs, and HE lineups.",
};

export const viewport: Viewport = {
  colorScheme: "dark",
  themeColor: "#038387",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${jetbrainsMono.variable} dark`}
    >
      <body className="min-h-dvh bg-slate-950 font-sans text-slate-100 antialiased selection:bg-brand-600/45 selection:text-slate-50">
        <DialogPolyfillInit />
        {children}
      </body>
    </html>
  );
}
