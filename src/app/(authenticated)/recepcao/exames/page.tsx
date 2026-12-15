"use client"

import { useEffect, useMemo } from "react"
import { CalendarDays, List, Play, CheckCircle2, ChevronRight, BarChart2, Globe } from "lucide-react"
import ExamesDashboardTab from "./dashboard-tab"
import VagasTab from "./vagas-tab"
import AgendamentoTab from "./agendamento-tab"
import ChegadaTab from "./chegada-tab"
import FilaTab from "./fila-tab"
import HistoricoTab from "./historico-tab"
import SisregTab from "./sisreg-tab"
import PacientesTab from "./pacientes-tab"
import { cn } from "@/lib/utils"
import { useAuth } from "@/lib/auth-context"
import { useTabContext } from "@/lib/tab-context"

export default function ExamesHubPage() {
  const { user } = useAuth()
  const { activeTab, setActiveTab, setModuleName } = useTabContext()

  const tabs = useMemo(() => [
    { id: "dashboard", label: "Dashboard", icon: BarChart2, adminOnly: false },
    { id: "pacientes", label: "Pacientes", icon: List, adminOnly: false },
    { id: "vagas", label: "Config. Vagas", icon: CheckCircle2, adminOnly: false },
    { id: "sisreg", label: "Pacientes SISREG", icon: Globe, adminOnly: false },
    { id: "agendamento", label: "Agendamentos", icon: CalendarDays, adminOnly: false },
    { id: "chegada", label: "Recepção / Chegada", icon: List, adminOnly: false },
    { id: "fila", label: "Fila de Atendimento", icon: Play, adminOnly: false },
    { id: "historico", label: "Historico", icon: List, adminOnly: false },
  ], [])

  const visibleTabs = useMemo(() => tabs.filter(t => !t.adminOnly || user?.role === "admin"), [tabs, user])

  useEffect(() => {
    setModuleName("Gestão de Exames")
    if (!activeTab || !visibleTabs.find(t => t.id === activeTab)) {
      setActiveTab("dashboard")
    }

    return () => {
      setModuleName("")
    }
  }, [visibleTabs, setModuleName, setActiveTab, activeTab])

  return (
    <div className="space-y-6 animate-in fade-in duration-700">
      {/* Abas do módulo: todas visíveis, sem rolagem */}
      <nav className="flex flex-wrap items-center gap-1 p-1.5 bg-slate-100 rounded-2xl w-fit max-w-full" aria-label="Seções de Exames">
        {visibleTabs.map((tab) => {
          const Icon = tab.icon
          const ativa = activeTab === tab.id
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              aria-current={ativa ? "page" : undefined}
              className={cn(
                "group relative flex items-center gap-2 px-4 py-2.5 rounded-xl transition-all duration-300 whitespace-nowrap",
                ativa ? "bg-white text-slate-800 shadow-sm font-bold" : "text-slate-500 hover:text-slate-700 hover:bg-white/60",
              )}
            >
              <Icon className={cn("h-3.5 w-3.5 shrink-0 transition-colors", ativa ? "text-teal-500" : "group-hover:text-teal-500")} />
              <span className="text-[11px] font-bold uppercase tracking-wide">{tab.label}</span>
              {ativa && <span className="absolute bottom-1 left-1/2 -translate-x-1/2 w-5 h-0.5 bg-teal-500 rounded-full" />}
            </button>
          )
        })}
      </nav>

      <div>
        {activeTab === "dashboard" && <ExamesDashboardTab />}
        {activeTab === "pacientes" && <PacientesTab />}
        {activeTab === "vagas" && <VagasTab />}
        {activeTab === "sisreg" && <SisregTab />}
        {activeTab === "agendamento" && <AgendamentoTab />}
        { activeTab === "chegada" && <ChegadaTab />}
        { activeTab === "fila" && <FilaTab />}
        { activeTab === "historico" && <HistoricoTab />}
      </div>
    </div>
  )
}

