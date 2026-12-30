"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useState } from "react"
import { Menu, X } from "lucide-react"
import { useAuth } from "@/lib/auth-context"
import { ICONES } from "@/components/pagina"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { GRUPOS, menuDoUsuario } from "@/lib/menu"
import { cn } from "@/lib/utils"
import { useSidebar } from "@/lib/sidebar-context"

const FOCO = "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
// No desktop é um trilho de ícones (a logo expande para mostrar os nomes); no celular, uma gaveta
const CAPSULA = "bg-card lg:border lg:border-border/60 lg:shadow-xs"

function Dica({ texto, children, oculta }: { texto: string; children: React.ReactNode; oculta?: boolean }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="right" sideOffset={10} className={oculta ? "hidden" : "hidden lg:block"}>{texto}</TooltipContent>
    </Tooltip>
  )
}

export function Sidebar() {
  const pathname = usePathname()
  const { user, logout, logos } = useAuth()
  const [aberto, setAberto] = useState(false)
  const itens = menuDoUsuario(user)
  const { expandido, alternar } = useSidebar()
  // classes que só valem no trilho recolhido
  const trilho = (classes: string) => (expandido ? "" : classes)

  return (
    <>
      <button
        type="button"
        aria-label={aberto ? "Fechar menu" : "Abrir menu"}
        aria-expanded={aberto}
        className={cn("fixed top-4 z-[45] lg:hidden h-11 w-11 grid place-items-center rounded-full border bg-card shadow-xs", FOCO, aberto ? "left-[17rem]" : "left-4")}
        onClick={() => setAberto(!aberto)}
      >
        {aberto ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
      </button>

      {aberto && <div className="fixed inset-0 bg-foreground/30 z-40 lg:hidden animate-in fade-in" onClick={() => setAberto(false)} />}

      <aside
        className={cn(
          "fixed left-0 top-0 z-50 h-dvh w-64 flex flex-col gap-3 p-3 transition-[transform,visibility] duration-200",
          "bg-card lg:bg-transparent lg:p-4",
          expandido ? "lg:w-64" : "lg:w-24 lg:items-center",
          aberto ? "translate-x-0" : "-translate-x-full invisible lg:visible lg:translate-x-0",
        )}
      >
        <button type="button" onClick={alternar} aria-expanded={expandido} aria-label={expandido ? "Recolher o menu" : "Expandir o menu"} title={expandido ? "Recolher o menu" : "Expandir o menu"}
          className={cn("shrink-0 flex items-center gap-3 lg:h-16 text-left", expandido ? "lg:w-full lg:px-3 lg:rounded-3xl" : "lg:w-16 lg:justify-center lg:rounded-full", CAPSULA, FOCO)}>
          {logos?.logo_hto ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logos.logo_hto} alt="" className="h-10 w-10 shrink-0 object-contain" />
          ) : (
            <span className="h-11 w-11 shrink-0 grid place-items-center rounded-full bg-brand-strong text-white"><ICONES.hospital className="h-5 w-5" /></span>
          )}
          <span className={cn("text-sm font-semibold leading-tight", trilho("lg:hidden"))}>Ambulatório<br />Digital</span>
        </button>

        <nav aria-label="Menu principal" className={cn("min-h-0 flex-1 lg:flex-none overflow-y-auto no-scrollbar lg:py-2", expandido ? "lg:w-full lg:px-2 lg:rounded-3xl" : "lg:w-16 lg:rounded-full", CAPSULA)}>
          {GRUPOS.map((grupo) => {
            const doGrupo = itens.filter((i) => i.grupo === grupo)
            if (!doGrupo.length) return null
            return (
              <div key={grupo} className="space-y-1 mt-3 first:mt-0 lg:mt-2 lg:pt-2 lg:border-t lg:border-border lg:first:mt-0 lg:first:pt-0 lg:first:border-t-0">
                {grupo !== "inicio" && <p className={cn("px-3 text-xs font-medium text-muted-foreground", trilho("lg:sr-only"))}>{grupo}</p>}
                {doGrupo.map((item) => {
                  const ativo = pathname.startsWith(item.href)
                  return (
                    <Dica key={item.id} texto={item.label} oculta={expandido}>
                      <Link
                        href={item.href}
                        onClick={() => setAberto(false)}
                        aria-current={ativo ? "page" : undefined}
                        className={cn(
                          "flex items-center gap-3 h-11 px-3 rounded-full text-sm font-medium transition-colors",
                          trilho("lg:mx-auto lg:w-11 lg:px-0 lg:justify-center"),
                          FOCO,
                          ativo ? "bg-primary text-primary-foreground shadow-md shadow-primary/30" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                        )}
                      >
                        <item.icon aria-hidden className="h-5 w-5 shrink-0" />
                        <span className={trilho("lg:sr-only")}>{item.label}</span>
                      </Link>
                    </Dica>
                  )
                })}
              </div>
            )
          })}
        </nav>

        <div className={cn("shrink-0 lg:mt-auto lg:py-2 flex", expandido ? "lg:w-full lg:px-2 lg:rounded-3xl" : "lg:w-16 lg:justify-center lg:rounded-full", CAPSULA)}>
          <Dica texto="Sair do sistema" oculta={expandido}>
            <button type="button" onClick={logout} className={cn("flex items-center gap-3 h-11 px-3 rounded-full text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground", trilho("lg:w-11 lg:px-0 lg:justify-center"), FOCO)}>
              <ICONES.sair aria-hidden className="h-5 w-5" />
              <span className={trilho("lg:sr-only")}>Sair do sistema</span>
            </button>
          </Dica>
        </div>
      </aside>
    </>
  )
}
