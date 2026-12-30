"use client"

import type React from "react"

import { useRouter, usePathname } from "next/navigation"
import { useEffect } from "react"
import { AuthProvider, useAuth } from "@/lib/auth-context"
import { Sidebar } from "@/components/sidebar"
import { Header } from "@/components/header"
import { Footer } from "@/components/footer"
import { SidebarProvider, useSidebar } from "@/lib/sidebar-context"
import { TabProvider } from "@/lib/tab-context"
import { Skeleton } from "@/components/ui/skeleton"
import { consultorioDoUsuario } from "@/lib/consultorio"

const adminRoutes = ["/dashboard", "/internacoes", "/admin", "/triagem", "/recepcao", "/portal", "/pacientes", "/resultados", "/senhas"]
const userRoutes = ["/dashboard", "/internacoes", "/triagem", "/recepcao", "/portal", "/resultados", "/senhas"]

function AuthenticatedLayoutContent({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth()
  const router = useRouter()
  const pathname = usePathname()

  useEffect(() => {
    if (!isLoading && !user) {
      router.push("/")
    }
  }, [user, isLoading, router])

  useEffect(() => {
    if (!isLoading && user) {
      // Contas de consultório só usam a tela do consultório
      if (consultorioDoUsuario(user.username)) {
        router.replace("/consultorio")
        return
      }
      const allowedRoutes = user.role === "admin" ? adminRoutes : userRoutes
      const hasAccess = allowedRoutes.some((route) => pathname.startsWith(route))

      // No redirect if at root/login
      if (pathname === "/") return

      if (!hasAccess) {
        if (user.role === "admin") {
          router.push("/dashboard")
        } else if (user.allowedModules && user.allowedModules.length > 0) {
          router.push("/dashboard")
        } else {
          router.push("/internacoes")
        }
      }
    }
  }, [user, isLoading, pathname, router])

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background p-6" role="status" aria-label="Carregando...">
        <div className="mx-auto max-w-5xl space-y-4">
          <Skeleton className="h-8 w-48" />
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {[0, 1, 2].map(i => <Skeleton key={i} className="h-24 rounded-xl" />)}
          </div>
          <Skeleton className="h-56 rounded-xl" />
          <span className="sr-only">Carregando...</span>
        </div>
      </div>
    )
  }

  if (!user || consultorioDoUsuario(user.username)) {
    return null
  }

  const allowedRoutes = user.role === "admin" ? adminRoutes : userRoutes
  // /resultados é sempre permitido para todos os usuários autenticados
  const hasAccess = allowedRoutes.some((route) => pathname.startsWith(route)) || pathname.startsWith("/resultados")

  if (!hasAccess) {
    return (
      <div className="min-h-screen bg-background p-6" role="status" aria-label="Redirecionando...">
        <div className="mx-auto max-w-5xl space-y-4">
          <Skeleton className="h-8 w-48" />
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {[0, 1, 2].map(i => <Skeleton key={i} className="h-24 rounded-xl" />)}
          </div>
          <Skeleton className="h-56 rounded-xl" />
          <span className="sr-only">Redirecionando...</span>
        </div>
      </div>
    )
  }

  return (
    <TabProvider>
      <div data-app-shell className="min-h-screen flex flex-col bg-background overflow-x-clip">
        <Sidebar />
        <Header />
        <MainContent>{children}</MainContent>
      </div>
    </TabProvider>
  )
}

function MainContent({ children }: { children: React.ReactNode }) {
  const { expandido } = useSidebar()
  const recuo = expandido ? "lg:pl-64" : "lg:pl-24"
  return (
    <>
      <main className={`flex-1 min-w-0 relative z-10 mt-20 transition-[padding] duration-200 ${recuo}`}>
        <div className="px-4 pb-4 lg:pl-2 lg:pr-6 max-w-[1800px] mx-auto">{children}</div>
      </main>
      <div className={`relative z-10 ${recuo}`}>
        <Footer className="static bg-transparent border-0" />
      </div>
    </>
  )
}

export default function AuthenticatedLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <SidebarProvider>
        <AuthenticatedLayoutContent>{children}</AuthenticatedLayoutContent>
      </SidebarProvider>
    </AuthProvider>
  )
}
