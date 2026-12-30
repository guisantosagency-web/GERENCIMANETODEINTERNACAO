"use client"

import React, { createContext, useContext, useState, useEffect } from "react"

interface SidebarContextType {
  /** Menu lateral aberto com os nomes (só no desktop). */
  expandido: boolean
  alternar: () => void
}

const SidebarContext = createContext<SidebarContextType | undefined>(undefined)

export function SidebarProvider({ children }: { children: React.ReactNode }) {
  const [expandido, setExpandido] = useState(false)

  // Lembra a escolha neste computador
  useEffect(() => {
    setExpandido(localStorage.getItem("sidebar-expandida") === "true")
  }, [])

  const alternar = () => {
    setExpandido((v) => {
      localStorage.setItem("sidebar-expandida", String(!v))
      return !v
    })
  }

  return <SidebarContext.Provider value={{ expandido, alternar }}>{children}</SidebarContext.Provider>
}

export function useSidebar() {
  const context = useContext(SidebarContext)
  if (context === undefined) {
    throw new Error("useSidebar must be used within a SidebarProvider")
  }
  return context
}
