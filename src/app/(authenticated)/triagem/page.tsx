"use client"

import { useState } from "react"
import { ClipboardCheck, ListFilter, LayoutDashboard, FormInput, FileHeart } from "lucide-react"
import { CabecalhoPagina, ICONES } from "@/components/pagina"
import { FOCO } from "@/components/central-dashboards/ui"
import { cn } from "@/lib/utils"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import FormularioTab from "./formulario-tab"
import AdmissaoEnfermagemTab from "./admissao-tab"
import DashboardAdmissaoTab from "./dashboard-admissao-tab"
import ListaTab from "./lista-tab"
import DashboardTab from "./dashboard-tab"

const LISTA = "h-auto max-w-full justify-start gap-1 overflow-x-auto rounded-full bg-card p-1 no-scrollbar"
const ABA = "h-10 flex-none rounded-full border-0 px-4 gap-2 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:ring-inset data-[state=active]:bg-brand-strong data-[state=active]:font-semibold data-[state=active]:text-white data-[state=active]:shadow-none"

const MODULOS = [
  { id: "checklist", label: "Checklist cirúrgico", icon: ClipboardCheck },
  { id: "admissao", label: "Admissão de enfermagem", icon: FileHeart },
]

export default function TriagemPage() {
  const [activeModule, setActiveModule] = useState("checklist")
  const [activeTabChecklist, setActiveTabChecklist] = useState("formulario")
  const [activeTabAdmissao, setActiveTabAdmissao] = useState("formulario")

  const checklist = activeModule === "checklist"

  return (
    <Tabs
      value={checklist ? activeTabChecklist : activeTabAdmissao}
      onValueChange={checklist ? setActiveTabChecklist : setActiveTabAdmissao}
      className="mx-auto w-full max-w-[1600px] gap-4"
    >
      <CabecalhoPagina
        icon={ICONES.triagem}
        titulo="Triagem"
        descricao={checklist ? "Checklist pré-operatório, lista de fichas e indicadores" : "Admissão de enfermagem dos pacientes internados"}
        acoes={
          <>
            <div role="group" aria-label="Módulo de triagem" className="flex flex-wrap gap-1 rounded-3xl bg-card p-1">
              {MODULOS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={activeModule === id}
                  onClick={() => setActiveModule(id)}
                  className={cn("h-10 px-4 rounded-full text-sm inline-flex items-center justify-center gap-2 transition-colors duration-150", FOCO, activeModule === id ? "bg-brand-soft text-brand-strong font-semibold" : "text-muted-foreground font-medium hover:text-foreground")}
                >
                  <Icon aria-hidden className="h-4 w-4 shrink-0" /> {label}
                </button>
              ))}
            </div>
            <TabsList className={LISTA}>
              <TabsTrigger value="formulario" className={ABA}>
                {checklist ? <ClipboardCheck aria-hidden /> : <FormInput aria-hidden />} {checklist ? "Checklist" : "Admissão"}
              </TabsTrigger>
              {checklist && (
                <TabsTrigger value="lista" className={ABA}>
                  <ListFilter aria-hidden /> Lista
                </TabsTrigger>
              )}
              <TabsTrigger value="dashboard" className={ABA}>
                <LayoutDashboard aria-hidden /> Dashboard
              </TabsTrigger>
            </TabsList>
          </>
        }
      />

      <TabsContent value="formulario" className="mt-0">
        {checklist ? <FormularioTab /> : <AdmissaoEnfermagemTab />}
      </TabsContent>
      {checklist && (
        <TabsContent value="lista" className="mt-0">
          <ListaTab />
        </TabsContent>
      )}
      <TabsContent value="dashboard" className="mt-0">
        {checklist ? <DashboardTab /> : <DashboardAdmissaoTab />}
      </TabsContent>
    </Tabs>
  )
}
