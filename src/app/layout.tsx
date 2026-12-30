import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const ibmPlexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-ibm-plex-sans",
  display: "swap",
});

const jetBrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "PathForge — Mazing Tower Defense & Live Pathfinding Visualizer",
  description:
    "Deterministic mazing tower defense with integrated Map Editor, live A*/Dijkstra/BFS visualization on weighted terrain, and shareable SeedRun URLs.",
};

export const viewport: Viewport = {
  themeColor: "#0F172A",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${ibmPlexSans.variable} ${jetBrainsMono.variable} dark`}>
      <body className="font-sans antialiased bg-[var(--color-background)] text-[var(--color-foreground)] selection:bg-[#22c55e]/30 selection:text-[#f8fafc]">
        {children}
      </body>
    </html>
  );
}
