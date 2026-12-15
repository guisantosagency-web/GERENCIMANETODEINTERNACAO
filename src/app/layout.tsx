import type React from "react"
import type { Metadata, Viewport } from "next"
import { Space_Grotesk, Outfit } from "next/font/google"
import { Analytics } from "@vercel/analytics/next"
import { SecurityShield } from "@/components/security-shield"
import { FeedbackHost } from "@/lib/feedback"
import "./globals.css"

const spaceGrotesk = Space_Grotesk({ 
  subsets: ["latin"],
  variable: "--font-space-grotesk",
})

const outfit = Outfit({ 
  subsets: ["latin"],
  variable: "--font-outfit",
})

export const metadata: Metadata = {
  title: "HTO Caxias - Protocolo de Internação",
  description: "Sistema de Gestão de Internações do Hospital de Trauma e Ortopedia de Caxias",
  generator: "v0.app",
}

export const viewport: Viewport = {
  themeColor: "#0f172a",
  width: "device-width",
  initialScale: 1,
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className={`${spaceGrotesk.variable} ${outfit.variable}`}>
      <body className="antialiased font-outfit bg-background text-foreground selection:bg-primary/30 selection:text-primary-foreground min-h-screen">
        <SecurityShield />
        <FeedbackHost />
        <main className="relative z-0">
          {children}
        </main>
        <Analytics />
      </body>
    </html>
  );
}