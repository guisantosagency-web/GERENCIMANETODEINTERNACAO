"use client"

import { useEffect, useMemo } from "react"
import { Globe } from "lucide-react"
import { ICONES } from "@/components/pagina"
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
    { id: "pacientes", label: "Pacientes", icon: ICONES.pacientes, grupo: "Cadastros", adminOnly: false },
    { id: "vagas", label: "Config. Vagas", icon: ICONES.vagas, grupo: "Cadastros", adminOnly: false },
    { id: "sisreg", label: "Pacientes SISREG", icon: Globe, grupo: "Cadastros", adminOnly: false },
    { id: "agendamento", label: "Agendamentos", icon: ICONES.agendar, grupo: "Fluxo do dia", adminOnly: false },
    { id: "chegada", label: "Recepção / Chegada", icon: ICONES.chegada, grupo: "Fluxo do dia", adminOnly: false },
    { id: "fila", label: "Fila de Atendimento", icon: ICONES.fila, grupo: "Fluxo do dia", adminOnly: false },
    { id: "historico", label: "Historico", icon: ICONES.historico, grupo: "Consulta", adminOnly: false },
  ], [])

  const visibleTabs = useMemo(() => tabs.filter(t => !t.adminOnly || user?.role === "admin"), [tabs, user])

  useEffect(() => {
    setModuleName("Gestão de Exames")
    if (!activeTab || !visibleTabs.find(t => t.id === activeTab)) {
      setActiveTab(visibleTabs[0].id)
    }

    return () => {
      setModuleName("")
    }
  }, [visibleTabs, setModuleName, setActiveTab, activeTab])

  return (
    <div className="space-y-4 animate-in fade-in duration-150">
      {/* Seções do módulo numa única faixa de pílulas (o topo do sistema não as mostra) */}
      <nav className="flex flex-wrap items-center gap-2 rounded-3xl border border-border/60 bg-card p-2" aria-label="Seções de Exames">
        {Array.from(new Set(visibleTabs.map(t => t.grupo))).map((grupo, i) => (
          <div key={grupo} role="group" aria-label={grupo} className={cn("flex max-w-full flex-wrap gap-1", i > 0 && "xl:border-l xl:pl-2")}>
            {visibleTabs.filter(t => t.grupo === grupo).map((tab) => {
              const Icon = tab.icon
              const ativa = activeTab === tab.id
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  aria-current={ativa ? "page" : undefined}
                  className={cn(
                    "flex h-10 items-center gap-2 whitespace-nowrap rounded-full px-4 text-sm transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    ativa ? "bg-brand-strong font-semibold text-white" : "font-medium text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  <Icon aria-hidden className="h-4 w-4 shrink-0" />
                  {tab.label}
                </button>
              )
            })}
          </div>
        ))}
      </nav>

      <div>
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
