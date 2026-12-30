"use client"

import { useSidebar } from "@/lib/sidebar-context"
import { usePathname } from "next/navigation"
import { useAuth } from "@/lib/auth-context"
import { cn } from "@/lib/utils"
import Link from "next/link"
import { useState } from "react"
import { format } from "date-fns"
import { ptBR } from "date-fns/locale"
import { ChevronDown, Search } from "lucide-react"
import { menuDoUsuario } from "@/lib/menu"
import { ICONES } from "@/components/pagina"

interface HeaderProps {
  moduleName?: string
  tabs?: { id: string, label: string, icon: any }[]
  activeTab?: string
  onTabChange?: (id: string) => void
}

import { useTabContext } from "@/lib/tab-context"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useRouter } from "next/navigation"

export function Header() {
  const { expandido } = useSidebar()
  const { user, logout } = useAuth()
  const { activeTab, setActiveTab, tabs } = useTabContext()
  const pathname = usePathname()
  const router = useRouter()
  const [busca, setBusca] = useState("")

  const handleLogout = () => {
    logout()
    router.push("/")
  }
  const handleChangeUser = handleLogout

  // Pílulas: abas da tela, se houver; senão, as telas vizinhas do mesmo grupo
  const itens = menuDoUsuario(user)
  const atual = itens.find((i) => pathname.startsWith(i.href))
  const vizinhas = atual && atual.grupo !== "inicio" ? itens.filter((i) => i.grupo === atual.grupo) : atual ? [atual] : []
  const pilula = (ativa: boolean) =>
    cn(
      "h-10 px-5 inline-flex items-center gap-2 rounded-full text-sm font-medium whitespace-nowrap shrink-0 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
      ativa ? "bg-brand-strong text-white" : "bg-card text-secondary-foreground hover:bg-accent",
    )

  const buscar = (e: React.FormEvent) => {
    e.preventDefault()
    const q = busca.trim()
    if (!q) return
    sessionStorage.setItem("hto_busca_global", q)
    if (pathname.startsWith("/pacientes")) window.dispatchEvent(new Event("busca-global"))
    else router.push("/pacientes")
    setBusca("")
  }

  return (
    <header className={`fixed top-0 right-0 left-0 z-30 h-20 bg-background/90 backdrop-blur ${expandido ? "lg:left-64" : "lg:left-24"}`}>
      <div className="h-full max-w-[1800px] mx-auto pl-[4.5rem] pr-4 lg:pl-2 lg:pr-6 flex items-center gap-3">
        <nav aria-label="Seções" className="flex items-center gap-2 overflow-x-auto no-scrollbar min-w-0 flex-1 py-1">
          {tabs && tabs.length > 0
            ? tabs.map((tab) => (
                <button key={tab.id} type="button" onClick={() => setActiveTab(tab.id)} aria-current={activeTab === tab.id ? "page" : undefined} className={pilula(activeTab === tab.id)}>
                  <tab.icon className="h-4 w-4" />
                  {tab.label}
                </button>
              ))
            : vizinhas.map((i) => (
                <Link key={i.id} href={i.href} aria-current={i === atual ? "page" : undefined} className={pilula(i === atual)}>
                  {i.label}
                </Link>
              ))}
        </nav>

        {user?.role === "admin" && (
          <form onSubmit={buscar} role="search" className="hidden md:flex items-center gap-2 h-11 px-4 w-64 xl:w-80 rounded-full bg-card border border-border/60 focus-within:ring-2 focus-within:ring-ring">
            <Search aria-hidden className="h-4 w-4 text-muted-foreground" />
            <input value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar paciente" placeholder="Buscar paciente..." className="flex-1 min-w-0 bg-transparent text-sm outline-none" />
          </form>
        )}
        <p className="hidden xl:flex items-center gap-2 h-11 px-4 rounded-full bg-card border border-border/60 text-sm font-medium whitespace-nowrap">
          <ICONES.data aria-hidden className="h-4 w-4 text-primary" />
          {format(new Date(), "EEE, d 'de' MMM", { locale: ptBR })}
        </p>
        <div className="shrink-0">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button aria-label={`Menu de ${user?.name ?? "usuário"}`} className="flex items-center gap-2 p-1.5 pr-3 rounded-full border border-border/60 bg-card hover:bg-muted transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
                <span className="hidden xl:block text-right order-last">
                  <span className="block text-sm font-medium text-foreground leading-tight">{user?.name.split(' ')[0]}</span>
                  <span className="block text-xs text-muted-foreground leading-tight">{user?.role === "admin" ? "Admin" : "Operador"}</span>
                </span>
                <span className="w-8 h-8 rounded-full bg-brand-strong flex items-center justify-center text-white font-semibold text-sm">
                  {user?.name.charAt(0).toUpperCase()}
                </span>
                <ChevronDown className="h-4 w-4 text-muted-foreground" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 mt-2 p-2 rounded-xl">
              <div className="px-2 py-2">
                <p className="text-xs text-muted-foreground">Usuário logado</p>
                <p className="text-sm font-semibold text-foreground">{user?.name}</p>
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleChangeUser} className="gap-3 py-2.5 cursor-pointer">
                <ICONES.recepcionista className="h-4 w-4" />
                Alterar Usuário
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleLogout} className="gap-3 py-2.5 cursor-pointer">
                <ICONES.sair className="h-4 w-4" />
                Sair do Sistema
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  )
}
