"use client"

import { useEffect, useMemo, useState } from "react"
import { FileDown, Loader2, Check } from "lucide-react"
import { createBrowserClient } from "@supabase/ssr"
import { Button } from "@/components/ui/button"
import { FOCO } from "@/components/central-dashboards/ui"
import { ICONES } from "@/components/pagina"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { avisar } from "@/lib/feedback"
import { coletarRelatorio, htmlRelatorio, type ModuloRelatorio } from "@/lib/relatorio-dashboard"
import { useAuth } from "@/lib/auth-context"
import { cn } from "@/lib/utils"
import { periodoDoPreset } from "@/lib/periodo"
import { format } from "date-fns"
import { PainelInternacoes } from "@/components/central-dashboards/painel-internacoes"
import { PainelConsultas } from "@/components/central-dashboards/painel-consultas"
import { PainelEntregas } from "@/components/central-dashboards/painel-entregas"
import { AdminDashboard } from "@/components/admin-dashboard"
import ExamesDashboardTab from "../recepcao/exames/dashboard-tab"
import TriagemDashboardTab from "../triagem/dashboard-tab"
import TriagemAdmissaoDashboardTab from "../triagem/dashboard-admissao-tab"

// CENTRAL DE DASHBOARDS: o período fica fixo no topo e vale para todas as abas;
// cada aba mostra os indicadores do seu módulo, com os filtros que fazem sentido para ele.

type AbaId = "internacoes" | "consulta" | "exames" | "retorno" | "entrega" | "triagem" | "admin"

const ABAS: { id: AbaId; label: string; icon: any; modulo?: string; sub?: string; soAdmin?: boolean; livre?: boolean }[] = [
  { id: "internacoes", label: "Internações", icon: ICONES.internacoes, modulo: "INTERNAÇÕES" },
  { id: "consulta", label: "Consultas", icon: ICONES.consulta, modulo: "RECEPCAO", sub: "CONSULTA" },
  { id: "retorno", label: "Retornos", icon: ICONES.retorno, modulo: "RECEPCAO", sub: "RETORNO" },
  { id: "exames", label: "Exames", icon: ICONES.exames, modulo: "RECEPCAO", sub: "EXAMES" },
  { id: "entrega", label: "Entregas", icon: ICONES.entrega, livre: true },
  { id: "triagem", label: "Triagem", icon: ICONES.triagem, modulo: "TRIAGEM" },
  { id: "admin", label: "Admin", icon: ICONES.admin, soAdmin: true },
]

const HOJE = () => format(new Date(), "yyyy-MM-dd")

export default function CentralDashboardsPage() {
  const { user, patients, doctors, logos } = useAuth()
  const supabase = useMemo(() => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!), [])
  const [exportando, setExportando] = useState(false)
  const [dialogoPdf, setDialogoPdf] = useState(false)
  const [escolhidos, setEscolhidos] = useState<AbaId[]>([])
  const [aba, setAba] = useState<AbaId | null>(null)
  // Período: só início e fim; abre no mês atual
  const [custom, setCustom] = useState({ inicio: HOJE().slice(0, 8) + "01", fim: HOJE() })

  // Lembra a última aba e o último período nesta sessão
  useEffect(() => {
    try {
      const a = sessionStorage.getItem("hto_dash_aba") as AbaId | null
      const c = sessionStorage.getItem("hto_dash_custom")
      if (a) setAba(a)
      if (c) setCustom(JSON.parse(c))
    } catch {}
  }, [])
  useEffect(() => {
    try {
      if (aba) sessionStorage.setItem("hto_dash_aba", aba)
      sessionStorage.setItem("hto_dash_custom", JSON.stringify(custom))
    } catch {}
  }, [aba, custom])

  const abas = useMemo(() => {
    if (user?.role === "admin") return ABAS
    const subs = (user?.allowedSubmodules || []).filter(x => ["CONSULTA", "RETORNO", "EXAMES"].includes(x))
    return ABAS.filter(a => {
      if (a.soAdmin) return false
      if (a.livre) return true
      if (a.sub) return !!user?.allowedModules?.includes(a.modulo!) && (subs.length === 0 || subs.includes(a.sub))
      return !!user?.allowedModules?.some(m => m === a.modulo || m === a.label.toUpperCase() || m === a.id.toUpperCase())
    })
  }, [user])

  const ativa = abas.find(a => a.id === aba) || abas[0]
  const periodo = useMemo(() => periodoDoPreset("custom", custom), [custom])

  const abrirExportacao = () => { setEscolhidos(ativa ? [ativa.id] : []); setDialogoPdf(true) }
  const alternar = (id: AbaId) => setEscolhidos(l => (l.includes(id) ? l.filter(x => x !== id) : [...l, id]))

  const exportarPdf = async () => {
    if (escolhidos.length === 0) { avisar("Escolha ao menos um módulo."); return }
    // A janela é aberta já no clique (antes de buscar os dados), senão o navegador bloqueia
    const janela = window.open("", "_blank")
    if (!janela) { avisar("O navegador bloqueou a janela do relatório. Libere pop-ups para este site."); return }
    janela.document.write("<p style='font-family:sans-serif;padding:24px;color:#475569'>Montando o relatório...</p>")
    setExportando(true)
    try {
      const secoes = await coletarRelatorio(escolhidos as ModuloRelatorio[], { supabase, patients, doctors, periodo })
      janela.document.open()
      janela.document.write(htmlRelatorio(secoes, periodo, logos, user?.name))
      janela.document.close()
      setDialogoPdf(false)
    } catch (e) {
      console.error(e)
      janela.close()
      avisar("Não foi possível montar o relatório. Tente de novo.")
    } finally {
      setExportando(false)
    }
  }

  const inicioDoAno = HOJE().slice(0, 4) + "-01-01"
  const ampliar = custom.inicio > inicioDoAno ? () => setCustom({ inicio: inicioDoAno, fim: HOJE() }) : undefined

  if (!ativa) return <p className="text-sm text-muted-foreground p-8">Você não tem módulos com dashboard liberados.</p>

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="mr-auto min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight leading-tight text-foreground">{`Olá, ${user?.name.split(" ")[0] ?? ""}`}</h1>
          <p className="text-sm text-muted-foreground">{`Resumo de ${ativa.label.toLowerCase()} · ${periodo.rotulo}`}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Período" className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-sm font-medium text-secondary-foreground">Início
              <input type="date" value={custom.inicio} max={custom.fim} onChange={e => e.target.value && setCustom(c => ({ ...c, inicio: e.target.value }))} className={cn("h-10 px-3 rounded-full border border-input bg-card text-sm text-foreground", FOCO)} />
            </label>
            <label className="flex items-center gap-2 text-sm font-medium text-secondary-foreground">Fim
              <input type="date" value={custom.fim} min={custom.inicio} onChange={e => e.target.value && setCustom(c => ({ ...c, fim: e.target.value }))} className={cn("h-10 px-3 rounded-full border border-input bg-card text-sm text-foreground", FOCO)} />
            </label>
          </div>
          <Button variant="outline" onClick={abrirExportacao} className="h-10 bg-card border-input">
            <FileDown className="h-4 w-4" /> Exportar PDF
          </Button>
        </div>
      </div>

      <Dialog open={dialogoPdf} onOpenChange={setDialogoPdf}>
        <DialogContent className="max-w-md rounded-xl p-0 overflow-hidden">
          <div className="px-6 pt-6">
            <DialogTitle className="text-base font-semibold text-foreground">Exportar relatório em PDF</DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground mt-1">
              Período: <b className="text-foreground">{periodo.rotulo}</b>. Escolha os módulos que entram no relatório.
            </DialogDescription>
          </div>
          <div className="px-6 py-4 space-y-2">
            <button onClick={() => setEscolhidos(escolhidos.length === abas.length ? [] : abas.map(a => a.id))} className={cn("text-sm font-medium text-brand-strong hover:underline rounded", FOCO)}>
              {escolhidos.length === abas.length ? "Limpar seleção" : "Selecionar todos"}
            </button>
            <div className="grid grid-cols-2 gap-2">
              {abas.map(a => {
                const on = escolhidos.includes(a.id)
                return (
                  <button key={a.id} onClick={() => alternar(a.id)} aria-pressed={on}
                    className={cn("h-12 px-3 rounded-lg border text-sm font-medium inline-flex items-center gap-2.5 text-left transition-colors duration-150", FOCO, on ? "bg-brand-soft border-primary text-brand-strong" : "bg-card text-secondary-foreground hover:bg-muted")}>
                    <span className={cn("h-5 w-5 rounded-md border grid place-items-center shrink-0", on ? "bg-primary border-primary text-primary-foreground" : "border-input")}>{on && <Check className="h-3.5 w-3.5" />}</span>
                    <a.icon className="h-4 w-4 shrink-0" />{a.label}
                  </button>
                )
              })}
            </div>
          </div>
          <div className="px-6 pb-6 flex gap-3">
            <Button variant="outline" onClick={() => setDialogoPdf(false)} className="h-10 border-input">Cancelar</Button>
            <Button onClick={exportarPdf} disabled={exportando || escolhidos.length === 0} className="flex-1 h-10">
              {exportando ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />} Gerar PDF ({escolhidos.length})
            </Button>
          </div>
        </DialogContent>
      </Dialog>



        <div className="flex gap-2 overflow-x-auto no-scrollbar py-1" role="tablist" aria-label="Módulos">
          {abas.map(a => {
            const on = a.id === ativa.id
            return (
              <button key={a.id} type="button" role="tab" id={`aba-${a.id}`} aria-controls="painel-dashboard" aria-selected={on} onClick={() => setAba(a.id)}
                className={cn("h-10 px-4 rounded-full border text-sm inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset", on ? "bg-brand-strong border-brand-strong text-white font-semibold" : "bg-card border-transparent text-muted-foreground font-medium hover:text-foreground")}>
                <a.icon className="h-4 w-4" />{a.label}
              </button>
            )
          })}
        </div>

      {/* Painel do módulo (recriado ao trocar de aba para carregar os dados dele) */}
      <div key={`${ativa.id}-${periodo.inicio}-${periodo.fim}`} id="painel-dashboard" role="tabpanel" aria-labelledby={`aba-${ativa.id}`} className="animate-in fade-in duration-150">
        {ativa.id === "internacoes" && <PainelInternacoes periodo={periodo} onAmpliar={ampliar} />}
        {ativa.id === "consulta" && <PainelConsultas periodo={periodo} modulo="Consulta" onAmpliar={ampliar} />}
        {ativa.id === "retorno" && <PainelConsultas periodo={periodo} modulo="Retorno" onAmpliar={ampliar} />}
        {ativa.id === "exames" && <ExamesDashboardTab periodoGlobal={periodo} />}
        {ativa.id === "entrega" && <PainelEntregas periodo={periodo} onAmpliar={ampliar} />}
        {ativa.id === "triagem" && (
          <div className="space-y-10">
            <section><h2 className="text-base font-semibold text-foreground mb-4">Triagem cirúrgica</h2><TriagemDashboardTab periodoGlobal={periodo} /></section>
            <section><h2 className="text-base font-semibold text-foreground mb-4">Admissão de enfermagem</h2><TriagemAdmissaoDashboardTab periodoGlobal={periodo} /></section>
          </div>
        )}
        {ativa.id === "admin" && <AdminDashboard periodoGlobal={periodo} />}
      </div>
    </div>
  )
}
