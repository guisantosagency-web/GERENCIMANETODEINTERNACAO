"use client"

import { useEffect, useMemo, useState } from "react"
import { Users, Stethoscope, UserRoundPlus, FlaskConical, PackageCheck, ClipboardCheck, Settings, CalendarRange, FileDown, Loader2, Check } from "lucide-react"
import { createBrowserClient } from "@supabase/ssr"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { avisar } from "@/lib/feedback"
import { coletarRelatorio, htmlRelatorio, type ModuloRelatorio } from "@/lib/relatorio-dashboard"
import { useAuth } from "@/lib/auth-context"
import { cn } from "@/lib/utils"
import { PRESETS, periodoDoPreset, type PresetPeriodo } from "@/lib/periodo"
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

const ABAS: { id: AbaId; label: string; icon: any; cor: string; modulo?: string; sub?: string; soAdmin?: boolean; livre?: boolean }[] = [
  { id: "internacoes", label: "Internações", icon: Users, cor: "bg-purple-500", modulo: "INTERNAÇÕES" },
  { id: "consulta", label: "Consultas", icon: Stethoscope, cor: "bg-orange-500", modulo: "RECEPCAO", sub: "CONSULTA" },
  { id: "retorno", label: "Retornos", icon: UserRoundPlus, cor: "bg-amber-500", modulo: "RECEPCAO", sub: "RETORNO" },
  { id: "exames", label: "Exames", icon: FlaskConical, cor: "bg-indigo-500", modulo: "RECEPCAO", sub: "EXAMES" },
  { id: "entrega", label: "Entregas", icon: PackageCheck, cor: "bg-cyan-500", livre: true },
  { id: "triagem", label: "Triagem", icon: ClipboardCheck, cor: "bg-emerald-500", modulo: "TRIAGEM" },
  { id: "admin", label: "Admin", icon: Settings, cor: "bg-slate-600", soAdmin: true },
]

const HOJE = () => format(new Date(), "yyyy-MM-dd")

export default function CentralDashboardsPage() {
  const { user, patients, doctors, logos } = useAuth()
  const supabase = useMemo(() => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!), [])
  const [exportando, setExportando] = useState(false)
  const [dialogoPdf, setDialogoPdf] = useState(false)
  const [escolhidos, setEscolhidos] = useState<AbaId[]>([])
  const [aba, setAba] = useState<AbaId | null>(null)
  const [preset, setPreset] = useState<PresetPeriodo>("mes")
  const [custom, setCustom] = useState({ inicio: HOJE(), fim: HOJE() })

  // Lembra a última aba e o último período nesta sessão
  useEffect(() => {
    try {
      const a = sessionStorage.getItem("hto_dash_aba") as AbaId | null
      const p = sessionStorage.getItem("hto_dash_preset") as PresetPeriodo | null
      const c = sessionStorage.getItem("hto_dash_custom")
      if (a) setAba(a)
      if (p) setPreset(p)
      if (c) setCustom(JSON.parse(c))
    } catch {}
  }, [])
  useEffect(() => {
    try {
      if (aba) sessionStorage.setItem("hto_dash_aba", aba)
      sessionStorage.setItem("hto_dash_preset", preset)
      sessionStorage.setItem("hto_dash_custom", JSON.stringify(custom))
    } catch {}
  }, [aba, preset, custom])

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
  const periodo = useMemo(() => periodoDoPreset(preset, custom), [preset, custom])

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

  if (!ativa) return <p className="text-sm text-slate-500 p-8">Você não tem módulos com dashboard liberados.</p>

  return (
    <div className="space-y-5 pb-24">
      <div className="px-1 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Dashboard</h1>
          <p className="text-sm text-slate-400 font-medium">Escolha o período uma vez e navegue pelos módulos</p>
        </div>
        <button onClick={abrirExportacao} className="h-11 px-5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-bold inline-flex items-center gap-2 shadow-sm">
          <FileDown className="h-4 w-4" /> Exportar PDF
        </button>
      </div>

      <Dialog open={dialogoPdf} onOpenChange={setDialogoPdf}>
        <DialogContent className="max-w-md rounded-3xl p-0 overflow-hidden">
          <div className="px-6 pt-6">
            <DialogTitle className="text-lg font-bold text-slate-800">Exportar relatório em PDF</DialogTitle>
            <DialogDescription className="text-sm text-slate-500 mt-1">
              Período: <b className="text-slate-700">{periodo.rotulo}</b>. Escolha os módulos que entram no relatório.
            </DialogDescription>
          </div>
          <div className="px-6 py-4 space-y-2">
            <button onClick={() => setEscolhidos(escolhidos.length === abas.length ? [] : abas.map(a => a.id))} className="text-xs font-bold text-teal-700 hover:underline">
              {escolhidos.length === abas.length ? "Limpar seleção" : "Selecionar todos"}
            </button>
            <div className="grid grid-cols-2 gap-2">
              {abas.map(a => {
                const on = escolhidos.includes(a.id)
                return (
                  <button key={a.id} onClick={() => alternar(a.id)} aria-pressed={on}
                    className={cn("h-12 px-3 rounded-xl border text-sm font-bold inline-flex items-center gap-2.5 text-left transition-all", on ? "bg-teal-50 border-teal-400 text-teal-800" : "bg-white border-slate-200 text-slate-600 hover:border-slate-300")}>
                    <span className={cn("h-5 w-5 rounded-md border grid place-items-center shrink-0", on ? "bg-teal-600 border-teal-600 text-white" : "border-slate-300")}>{on && <Check className="h-3.5 w-3.5" />}</span>
                    <a.icon className="h-4 w-4 shrink-0" />{a.label}
                  </button>
                )
              })}
            </div>
          </div>
          <div className="px-6 pb-6 flex gap-3">
            <button onClick={() => setDialogoPdf(false)} className="h-11 px-5 rounded-xl border border-slate-300 text-sm font-bold text-slate-700 hover:bg-slate-50">Cancelar</button>
            <button onClick={exportarPdf} disabled={exportando || escolhidos.length === 0} className="flex-1 h-11 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-sm font-bold inline-flex items-center justify-center gap-2">
              {exportando ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />} Gerar PDF ({escolhidos.length})
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Período e abas, fixos no topo */}
      <div className="sticky top-0 z-30 -mx-4 px-4 py-3 bg-[#F4F7F9]/90 backdrop-blur border-b border-slate-200/60 space-y-3">
        <div className="bg-white rounded-2xl border border-slate-200/70 shadow-sm p-3 flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="flex items-center gap-2.5 lg:mr-3">
            <span className="h-10 w-10 rounded-xl bg-blue-50 text-blue-600 border border-blue-100 grid place-items-center"><CalendarRange className="h-5 w-5" /></span>
            <div className="leading-tight">
              <p className="text-[11px] font-semibold text-slate-400">Período</p>
              <p className="text-sm font-bold text-slate-800">{periodo.rotulo}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {PRESETS.map(p => (
              <button key={p.id} onClick={() => setPreset(p.id)} aria-pressed={preset === p.id}
                className={cn("h-9 px-3.5 rounded-xl text-xs font-bold border transition-all", preset === p.id ? "bg-slate-800 border-slate-800 text-white" : "bg-white border-slate-200 text-slate-600 hover:border-slate-300")}>
                {p.rotulo}
              </button>
            ))}
            <button onClick={() => setPreset("custom")} aria-pressed={preset === "custom"}
              className={cn("h-9 px-3.5 rounded-xl text-xs font-bold border transition-all", preset === "custom" ? "bg-slate-800 border-slate-800 text-white" : "bg-white border-slate-200 text-slate-600 hover:border-slate-300")}>
              Personalizado
            </button>
            {preset === "custom" && (
              <div className="flex items-center gap-2">
                <input type="date" value={custom.inicio} max={custom.fim} onChange={e => setCustom(c => ({ ...c, inicio: e.target.value }))} className="h-9 px-3 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 bg-white" />
                <span className="text-xs text-slate-400">até</span>
                <input type="date" value={custom.fim} min={custom.inicio} onChange={e => setCustom(c => ({ ...c, fim: e.target.value }))} className="h-9 px-3 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 bg-white" />
              </div>
            )}
          </div>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-0.5" role="tablist" aria-label="Módulos">
          {abas.map(a => {
            const on = a.id === ativa.id
            return (
              <button key={a.id} role="tab" aria-selected={on} onClick={() => setAba(a.id)}
                className={cn("h-11 px-4 rounded-xl text-sm font-bold border inline-flex items-center gap-2 whitespace-nowrap transition-all", on ? `${a.cor} border-transparent text-white shadow-md` : "bg-white border-slate-200 text-slate-600 hover:border-slate-300")}>
                <a.icon className="h-4 w-4" />{a.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Painel do módulo (recriado ao trocar de aba para carregar os dados dele) */}
      <div key={`${ativa.id}-${periodo.inicio}-${periodo.fim}`} className="animate-in fade-in duration-300">
        {ativa.id === "internacoes" && <PainelInternacoes periodo={periodo} />}
        {ativa.id === "consulta" && <PainelConsultas periodo={periodo} modulo="Consulta" />}
        {ativa.id === "retorno" && <PainelConsultas periodo={periodo} modulo="Retorno" />}
        {ativa.id === "exames" && <ExamesDashboardTab periodoGlobal={periodo} />}
        {ativa.id === "entrega" && <PainelEntregas periodo={periodo} />}
        {ativa.id === "triagem" && (
          <div className="space-y-10">
            <section><h2 className="text-base font-bold text-slate-700 mb-4">Triagem cirúrgica</h2><TriagemDashboardTab periodoGlobal={periodo} /></section>
            <section><h2 className="text-base font-bold text-slate-700 mb-4">Admissão de enfermagem</h2><TriagemAdmissaoDashboardTab periodoGlobal={periodo} /></section>
          </div>
        )}
        {ativa.id === "admin" && <AdminDashboard periodoGlobal={periodo} />}
      </div>
    </div>
  )
}
