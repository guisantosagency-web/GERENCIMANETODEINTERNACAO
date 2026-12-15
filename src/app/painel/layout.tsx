import type { Metadata, Viewport } from "next"

// O painel pode ser instalado como app (tela inicial da TV / do computador):
// abre direto em tela cheia, sem barra de endereço.
export const metadata: Metadata = {
  title: "Painel de Chamada - HTO Caxias",
  manifest: "/painel.webmanifest",
  appleWebApp: { capable: true, title: "Painel HTO", statusBarStyle: "black-translucent" },
  icons: {
    icon: "/images/painel-icon-192.png",
    apple: "/images/painel-apple-icon.png",
  },
}

export const viewport: Viewport = {
  themeColor: "#0f172a",
}

export default function PainelLayout({ children }: { children: React.ReactNode }) {
  return children
}
