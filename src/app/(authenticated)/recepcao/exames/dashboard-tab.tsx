"use client"

import { normalizarMunicipio } from "@/lib/municipio"
import { useState, useMemo, useEffect } from "react"
import { createBrowserClient } from "@supabase/ssr"
import {
  Loader2, RefreshCw, CheckCircle2, CalendarX2, BarChart3, Activity, Users, Clock,
  Target, MapPin, TrendingUp, FlaskConical
} from "lucide-react"
import { format } from "date-fns"
import { ptBR } from "date-fns/locale"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import { semPacienteTeste } from "@/lib/paciente-teste"
import { agrupamento, listarDias, type Periodo } from "@/lib/periodo"

const MONTHS_NAMES = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"
]

const TONS = {
  teal: { icone: "bg-teal-50 text-teal-600 border-teal-100", barra: "bg-teal-500" },
  blue: { icone: "bg-blue-50 text-blue-600 border-blue-100", barra: "bg-blue-500" },
  emerald: { icone: "bg-emerald-50 text-emerald-600 border-emerald-100", barra: "bg-emerald-500" },
  rose: { icone: "bg-rose-50 text-rose-600 border-rose-100", barra: "bg-rose-500" },
  amber: { icone: "bg-amber-50 text-amber-600 border-amber-100", barra: "bg-amber-500" },
} as const

function Kpi({ titulo, valor, detalhe, icon: Icon, tom, pct }: { titulo: string; valor: string | number; detalhe: string; icon: any; tom: keyof typeof TONS; pct?: number }) {
  const t = TONS[tom]
  return (
    <div className="bg-white rounded-3xl p-5 border border-slate-200/70 shadow-sm">
      <div className="flex items-center justify-between">
        <span className={cn("h-10 w-10 rounded-xl border grid place-items-center", t.icone)}><Icon className="h-5 w-5" /></span>
        {pct !== undefined && <span className="text-xs font-bold text-slate-400 tabular-nums">{pct.toFixed(0)}%</span>}
      </div>
      <p className="mt-4 text-3xl font-bold text-slate-800 tabular-nums leading-none">{valor}</p>
      <p className="mt-1.5 text-sm font-semibold text-slate-600">{titulo}</p>
      <p className="text-xs text-slate-400">{detalhe}</p>
      {pct !== undefined && <div className="mt-3 h-1.5 rounded-full bg-slate-100 overflow-hidden"><div className={cn("h-full rounded-full transition-all duration-700", t.barra)} style={{ width: `${Math.min(100, pct)}%` }} /></div>}
    </div>
  )
}

function Secao({ icon: Icon, titulo, detalhe, children, className }: { icon: any; titulo: string; detalhe?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("bg-white rounded-3xl p-6 border border-slate-200/70 shadow-sm", className)}>
      <div className="flex items-center gap-3 mb-5">
        <span className="h-10 w-10 rounded-xl bg-slate-50 text-slate-500 border border-slate-200 grid place-items-center"><Icon className="h-5 w-5" /></span>
        <div>
          <h3 className="text-base font-bold text-slate-800 leading-tight">{titulo}</h3>
          {detalhe && <p className="text-xs text-slate-400 font-medium">{detalhe}</p>}
        </div>
      </div>
      {children}
    </section>
  )
}

const campo = "h-10 bg-white border border-slate-300 rounded-xl text-sm font-semibold text-slate-700 px-3 cursor-pointer outline-none focus:border-teal-500 focus:ring-4 focus:ring-teal-500/15"

// Com a prop `periodoGlobal` (central de dashboards) o período vem de fora e os filtros próprios somem
export default function ExamesDashboardTab({ periodoGlobal }: { periodoGlobal?: Periodo } = {}) {
  const [mounted, setMounted] = useState(false)
  const [appointments, setAppointments] = useState<any[]>([])
  const [hoje, setHoje] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)

  const [selectedDay, setSelectedDay] = useState<string | null>(null)
  const [selectedMonth, setSelectedMonth] = useState<string | null>(new Date().getMonth() + 1 + "")
  const [selectedYear, setSelectedYear] = useState<string | null>(new Date().getFullYear().toString())

  const supabase = useMemo(() => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!), [])

  const [isDetailsOpen, setIsDetailsOpen] = useState(false)
  const [selectedProcDetails, setSelectedProcDetails] = useState<{ name: string; count: number; subDetails: { detailName: string; count: number }[] } | null>(null)

  const loadData = async (year?: string | null, month?: string | null) => {
    setIsLoading(true)
    try {
      let query = supabase.from("exam_appointments").select("*").neq("status", "cancelado")
      if (periodoGlobal) {
        query = query.gte("exam_date", periodoGlobal.inicio).lte("exam_date", periodoGlobal.fim)
      } else if (year && !month) {
        query = query.gte("exam_date", `${year}-01-01`).lte("exam_date", `${year}-12-31`)
      } else if (year && month) {
        const start = format(new Date(parseInt(year), parseInt(month) - 1, 1), "yyyy-MM-dd")
        const end = format(new Date(parseInt(year), parseInt(month), 0), "yyyy-MM-dd")
        query = query.gte("exam_date", start).lte("exam_date", end)
      } else {
        const y = new Date().getFullYear().toString()
        query = query.gte("exam_date", `${y}-01-01`).lte("exam_date", `${y}-12-31`)
      }
      // "Hoje" vem de consulta própria: não depende do período escolhido nos filtros
      const todayStr = format(new Date(), "yyyy-MM-dd")
      const [{ data: appts, error }, { data: tod }] = await Promise.all([
        query,
        supabase.from("exam_appointments").select("status, patient_name, cpf").eq("exam_date", todayStr).neq("status", "cancelado"),
      ])
      if (!error && appts) setAppointments(semPacienteTeste(appts))
      setHoje(semPacienteTeste(tod || []))
    } catch (e) {
      console.error(e)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    setMounted(true)
    loadData(selectedYear, selectedMonth)
  }, [selectedYear, selectedMonth, periodoGlobal?.inicio, periodoGlobal?.fim])

  const availableYears = useMemo(() => {
    const cy = new Date().getFullYear()
    const years = new Set([cy.toString(), (cy - 1).toString(), (cy - 2).toString()])
    appointments.forEach(a => { if (a.exam_date) years.add(a.exam_date.substring(0, 4)) })
    return Array.from(years).sort().reverse()
  }, [appointments])

  const daysInMonth = useMemo(() => {
    if (!selectedMonth || !selectedYear) return []
    const days = new Date(parseInt(selectedYear), parseInt(selectedMonth), 0).getDate()
    return Array.from({ length: days }, (_, i) => (i + 1).toString())
  }, [selectedMonth, selectedYear])

  const filteredRecords = useMemo(() => {
    if (!selectedDay) return appointments
    return appointments.filter(r => r.exam_date?.substring(8, 10) === selectedDay.padStart(2, "0"))
  }, [appointments, selectedDay])

  const stats = useMemo(() => {
    const total = filteredRecords.length
    const uniquePatients = new Set(filteredRecords.map(r => r.patient_name)).size
    const faltas = filteredRecords.filter(r => r.status === "falta").length
    const presencas = filteredRecords.filter(r => ["presente", "realizando", "finalizado"].includes(r.status)).length
    const concluded = presencas + faltas
    const absRate = concluded > 0 ? (faltas / concluded) * 100 : 0
    const presRate = concluded > 0 ? (presencas / concluded) * 100 : 0

    // Hoje
    const inQueue = hoje.filter(a => a.status === "presente").length
    const realizando = hoje.filter(a => a.status === "realizando").length
    const finishedToday = hoje.filter(a => a.status === "finalizado").length
    const faltasToday = hoje.filter(a => a.status === "falta").length
    const totalToday = hoje.length
    const aguardandoChegada = Math.max(0, totalToday - inQueue - realizando - finishedToday - faltasToday)

    // Procedimentos (agrupa tomografias)
    const procMap: Record<string, any[]> = {}
    filteredRecords.forEach(r => {
      const bruto = (r.procedure_name || "").toUpperCase()
      const tipo = (r.exam_type || "").toUpperCase()
      const sem = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      const nome = sem(bruto), t2 = sem(tipo)
      let pName: string
      if (nome.includes("TOMOGRAFIA") || nome.includes("ANGIO") || t2.includes("TOMOGRAFIA") || t2.includes("ANGIO")) {
        pName = (nome.includes("COM CONTRASTE") || t2.includes("COM CONTRASTE") || nome.includes("ANGIO") || t2.includes("ANGIO")) ? "TOMOGRAFIA COM CONTRASTE" : "TOMOGRAFIA SEM CONTRASTE"
      } else if (nome.includes("RESSONANCIA")) pName = "RESSONÂNCIA"
      else if (nome.includes("ULTRASSOM") || nome.includes("ECOGRAFIA") || t2.includes("ULTRASSOM")) pName = "ULTRASSOM"
      else if (nome.includes("RAIO X") || nome.includes("RADIOGRAFIA")) pName = "RAIO X"
      else if (nome.includes("ELETROCARDIOGRAMA") || nome === "ECG") pName = "ELETROCARDIOGRAMA"
      else if (nome.includes("LABORATORIA") || t2 === "SANGUE" || /^(DOSAGEM|DETERMINACAO|CONTAGEM|HEMOGRAMA|PESQUISA|EXAME DE URINA|URINA|GLICOSE)/.test(nome)) pName = "LABORATORIAIS"
      else pName = bruto ? "OUTROS PROCEDIMENTOS" : "NÃO INFORMADO"
      if (!procMap[pName]) procMap[pName] = []
      procMap[pName].push(r)
    })
    const procedures = Object.entries(procMap).map(([name, records]) => {
      const originalMap: Record<string, number> = {}
      records.forEach(r => {
        const typeStr = r.exam_type && String(r.exam_type).trim().length > 0 ? ` [${r.exam_type}]` : ""
        const label = `${r.procedure_name || "NÃO INFORMADO"}${typeStr}`.toUpperCase()
        originalMap[label] = (originalMap[label] || 0) + 1
      })
      const subDetails = Object.entries(originalMap).map(([detailName, count]) => ({ detailName, count })).sort((a, b) => b.count - a.count)
      return { name, count: records.length, subDetails }
    }).sort((a, b) => b.count - a.count)

    // Municípios (top 6)
    const munMap: Record<string, number> = {}
    filteredRecords.forEach(r => { const m = normalizarMunicipio(r.municipio); munMap[m] = (munMap[m] || 0) + 1 })
    const municipios = Object.entries(munMap).map(([nome, qtd]) => ({ nome, qtd })).sort((a, b) => b.qtd - a.qtd)

    // Evolução: por hora (dia), por dia (mês) ou por mês (ano)
    const serieMap: Record<string, number> = {}
    let serieTitulo = "Exames por mês"
    const modo = periodoGlobal ? agrupamento(periodoGlobal) : selectedDay ? "hora" : selectedMonth ? "dia" : "mes"
    filteredRecords.forEach(r => {
      let k: string
      if (modo === "hora") k = String(r.exam_time || "--").substring(0, 2)
      else if (modo === "dia") k = periodoGlobal ? (r.exam_date || "").substring(0, 10) : (r.exam_date || "").substring(8, 10)
      else k = periodoGlobal ? (r.exam_date || "").substring(0, 7) : (r.exam_date || "").substring(5, 7)
      serieMap[k] = (serieMap[k] || 0) + 1
    })
    let serie: { rotulo: string; qtd: number }[]
    if (modo === "hora") {
      serieTitulo = "Exames por horário"
      serie = Object.keys(serieMap).sort().map(k => ({ rotulo: `${k}h`, qtd: serieMap[k] }))
    } else if (modo === "dia") {
      serieTitulo = "Exames por dia"
      serie = periodoGlobal
        ? listarDias(periodoGlobal).map(d => ({ rotulo: d.slice(8, 10), qtd: serieMap[d] || 0 }))
        : daysInMonth.map(d => ({ rotulo: d.padStart(2, "0"), qtd: serieMap[d.padStart(2, "0")] || 0 }))
    } else if (periodoGlobal) {
      serie = Object.keys(serieMap).sort().map(k => ({ rotulo: MONTHS_NAMES[parseInt(k.slice(5, 7)) - 1].substring(0, 3), qtd: serieMap[k] }))
    } else {
      serie = MONTHS_NAMES.map((m, i) => ({ rotulo: m.substring(0, 3), qtd: serieMap[String(i + 1).padStart(2, "0")] || 0 }))
    }

    return { total, uniquePatients, faltas, presencas, absRate, presRate, inQueue, realizando, finishedToday, faltasToday, totalToday, aguardandoChegada, procedures, municipios, serie, serieTitulo }
  }, [filteredRecords, hoje, selectedDay, selectedMonth, daysInMonth, periodoGlobal])

  if (!mounted) return null
  if (isLoading) return <div className="h-96 flex items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-teal-500" /></div>

  const rotuloPeriodo = periodoGlobal ? periodoGlobal.rotulo : selectedDay && selectedMonth
    ? `${selectedDay.padStart(2, "0")} de ${MONTHS_NAMES[parseInt(selectedMonth) - 1]} de ${selectedYear}`
    : selectedMonth ? `${MONTHS_NAMES[parseInt(selectedMonth) - 1]} de ${selectedYear}` : `Ano de ${selectedYear}`
  const maxSerie = Math.max(1, ...stats.serie.map(s => s.qtd))
  const mediaSerie = stats.serie.length ? stats.serie.reduce((a, s) => a + s.qtd, 0) / stats.serie.length : 0
  const CORES_PROC: Record<string, string> = {
    "LABORATORIAIS": "#e11d48", "TOMOGRAFIA SEM CONTRASTE": "#4f46e5", "TOMOGRAFIA COM CONTRASTE": "#7c3aed", "ULTRASSOM": "#0891b2",
    "RAIO X": "#d97706", "RESSONÂNCIA": "#059669", "ELETROCARDIOGRAMA": "#db2777", "OUTROS PROCEDIMENTOS": "#64748b", "NÃO INFORMADO": "#94a3b8",
  }
  const corProc = (n: string) => CORES_PROC[n] || "#64748b"
  const totalProc = stats.procedures.reduce((a, p) => a + p.count, 0)
  const anel = 2 * Math.PI * 42
  const pctFinal = stats.totalToday > 0 ? Math.round((stats.finishedToday / stats.totalToday) * 100) : 0
  const maxProc = Math.max(1, ...stats.procedures.map(p => p.count))
  const maxMun = Math.max(1, ...stats.municipios.map(m => m.qtd))
  const eficiencia = stats.totalToday > 0 ? Math.round((stats.finishedToday / stats.totalToday) * 100) : 0
  const segmentosHoje = [
    { r: "Aguardando chegada", n: stats.aguardandoChegada, cor: "bg-slate-300" },
    { r: "Na fila", n: stats.inQueue, cor: "bg-orange-400" },
    { r: "Realizando", n: stats.realizando, cor: "bg-blue-500" },
    { r: "Finalizados", n: stats.finishedToday, cor: "bg-emerald-500" },
    { r: "Faltas", n: stats.faltasToday, cor: "bg-rose-400" },
  ]

  return (
    <div className="space-y-6 animate-in fade-in duration-500 relative pb-20">

      {/* FILTROS (somem na central: o período vem do topo) */}
      {!periodoGlobal && <div className="bg-white rounded-2xl p-4 md:p-5 shadow-sm border border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 rounded-xl bg-teal-50 text-teal-600 border border-teal-100 grid place-items-center"><Target className="h-5 w-5" /></div>
          <div>
            <h2 className="text-base font-bold text-slate-800 leading-tight">Painel de desempenho</h2>
            <p className="text-[11px] text-slate-400 font-medium">Período: <b className="text-slate-600">{rotuloPeriodo}</b></p>
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1"><span className="text-[11px] font-semibold text-slate-500 ml-0.5">Ano</span>
            <select value={selectedYear || ""} onChange={e => { setSelectedYear(e.target.value); setSelectedDay(null) }} className={campo}>
              {availableYears.map(y => <option key={y} value={y}>{y}</option>)}
            </select></label>
          <label className="flex flex-col gap-1"><span className="text-[11px] font-semibold text-slate-500 ml-0.5">Mês</span>
            <select value={selectedMonth || ""} onChange={e => { setSelectedMonth(e.target.value || null); setSelectedDay(null) }} className={campo}>
              <option value="">Todos os meses</option>
              {MONTHS_NAMES.map((m, i) => <option key={m} value={i + 1 + ""}>{m}</option>)}
            </select></label>
          <label className="flex flex-col gap-1"><span className="text-[11px] font-semibold text-slate-500 ml-0.5">Dia</span>
            <select value={selectedDay || ""} onChange={e => setSelectedDay(e.target.value || null)} disabled={!selectedMonth} className={cn(campo, "disabled:opacity-50 disabled:cursor-not-allowed")}>
              <option value="">Todos os dias</option>
              {daysInMonth.map(d => <option key={d} value={d}>{d.padStart(2, "0")}</option>)}
            </select></label>
          <button type="button" onClick={() => { setSelectedDay(null); setSelectedMonth(new Date().getMonth() + 1 + ""); setSelectedYear(new Date().getFullYear().toString()) }}
            className="h-10 px-3.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-600 hover:bg-slate-50 inline-flex items-center gap-1.5" title="Voltar para o mês atual">
            <RefreshCw className="h-3.5 w-3.5" /> Mês atual
          </button>
        </div>
      </div>}

      {/* KPIs */}
      <div className="grid grid-cols-2 xl:grid-cols-5 gap-4">
        <Kpi titulo="Exames" valor={stats.total} detalhe="agendados no período" icon={Activity} tom="teal" />
        <Kpi titulo="Pacientes" valor={stats.uniquePatients} detalhe="pessoas diferentes" icon={Users} tom="blue" />
        <Kpi titulo="Presenças" valor={stats.presencas} detalhe="compareceram" icon={CheckCircle2} tom="emerald" pct={stats.presRate} />
        <Kpi titulo="Faltas" valor={stats.faltas} detalhe="não compareceram" icon={CalendarX2} tom="rose" />
        <Kpi titulo="Absenteísmo" valor={`${stats.absRate.toFixed(1)}%`} detalhe="faltas entre os que já passaram" icon={BarChart3} tom="amber" pct={stats.absRate} />
      </div>

      {/* HOJE + EVOLUÇÃO */}
      <div className="grid xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-6">
        <Secao icon={Clock} titulo="Hoje" detalhe={format(new Date(), "EEEE, dd 'de' MMMM", { locale: ptBR })}>
          <div className="flex items-center gap-5">
            <div className="relative h-28 w-28 shrink-0">
              <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
                <circle cx="50" cy="50" r="42" fill="none" stroke="#f1f5f9" strokeWidth="10" />
                <circle cx="50" cy="50" r="42" fill="none" stroke="#14b8a6" strokeWidth="10" strokeLinecap="round" strokeDasharray={`${(pctFinal / 100) * anel} ${anel}`} className="transition-all duration-700" />
              </svg>
              <div className="absolute inset-0 grid place-items-center text-center"><div><p className="text-2xl font-bold text-teal-600 tabular-nums leading-none">{eficiencia}%</p><p className="text-[10px] text-slate-400 mt-1 font-semibold">finalizados</p></div></div>
            </div>
            <div>
              <p className="text-5xl font-bold text-slate-800 tabular-nums leading-none">{stats.totalToday}</p>
              <p className="text-xs text-slate-400 mt-1.5">agendamentos hoje</p>
            </div>
          </div>
          <div className="mt-4 h-3 rounded-full bg-slate-100 overflow-hidden flex">
            {stats.totalToday > 0 && segmentosHoje.filter(s => s.n > 0).map(s => <div key={s.r} className={cn("h-full", s.cor)} style={{ width: `${(s.n / stats.totalToday) * 100}%` }} title={`${s.r}: ${s.n}`} />)}
          </div>
          <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2">
            {segmentosHoje.map(s => (
              <li key={s.r} className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 text-slate-600"><span className={cn("h-2.5 w-2.5 rounded-full", s.cor)} />{s.r}</span>
                <b className="text-slate-800 tabular-nums">{s.n}</b>
              </li>
            ))}
          </ul>
        </Secao>

        <Secao icon={TrendingUp} titulo={stats.serieTitulo} detalhe={rotuloPeriodo}>
          {stats.serie.every(s => s.qtd === 0) ? (
            <p className="py-12 text-center text-sm text-slate-400">Nenhum exame no período.</p>
          ) : (
            <div className="relative">
              <div className="absolute inset-x-0 top-0 h-48 pointer-events-none">
                {[0, 1, 2, 3].map(i => <div key={i} className="absolute inset-x-0 border-t border-dashed border-slate-100" style={{ top: `${i * 25}%` }} />)}
                {mediaSerie > 0 && <div className="absolute inset-x-0 border-t border-dashed border-amber-400" style={{ bottom: `${Math.min(85, (mediaSerie / maxSerie) * 85) + 14}%` }}><span className="absolute right-0 -top-4 text-[10px] font-bold text-amber-600 bg-white px-1">média {mediaSerie.toFixed(1)}</span></div>}
              </div>
            <div className="relative flex items-end gap-1.5 h-48">
              {stats.serie.map(s => (
                <div key={s.rotulo} className="flex-1 min-w-0 h-full flex flex-col justify-end items-center gap-1 group" title={`${s.rotulo}: ${s.qtd} exame(s)`}>
                  <span className={cn("text-[10px] font-bold tabular-nums", s.qtd === 0 ? "text-transparent" : "text-slate-500 group-hover:text-teal-700")}>{s.qtd}</span>
                  <div className={cn("w-full rounded-t-md transition-all", s.qtd === 0 ? "bg-slate-100" : "bg-teal-500 group-hover:bg-teal-600")} style={{ height: `${Math.max(s.qtd === 0 ? 3 : 6, (s.qtd / maxSerie) * 100)}%`, maxHeight: "85%" }} />
                  <span className="text-[10px] text-slate-400 font-semibold truncate max-w-full">{s.rotulo}</span>
                </div>
              ))}
            </div>
            </div>
          )}
        </Secao>
      </div>

      {/* PROCEDIMENTOS + MUNICÍPIOS */}
      <div className="grid xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] gap-6">
        <Secao icon={FlaskConical} titulo="Procedimentos" detalhe="Clique em um exame para ver as especificações">
          {stats.procedures.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-400">Nenhum exame encontrado no filtro.</p>
          ) : (
            <>
            <div className="mb-4 h-3.5 rounded-full overflow-hidden flex bg-slate-100">
              {stats.procedures.map(p => <div key={p.name} title={`${p.name}: ${p.count}`} style={{ width: `${(p.count / Math.max(1, totalProc)) * 100}%`, background: corProc(p.name) }} />)}
            </div>
            <ul className="space-y-1">
              {stats.procedures.map(p => (
                <li key={p.name}>
                  <button type="button" onClick={() => { setSelectedProcDetails(p); setIsDetailsOpen(true) }}
                    className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-slate-50 transition-colors group">
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <span className="font-semibold text-slate-700 group-hover:text-slate-900 truncate flex items-center gap-2"><span className="h-3 w-3 rounded-[4px] shrink-0" style={{ background: corProc(p.name) }} />{p.name}<span className="text-[10px] font-semibold text-slate-400 normal-case">{p.subDetails.length} {p.subDetails.length === 1 ? "tipo" : "tipos"}</span></span>
                      <span className="shrink-0 tabular-nums"><b className="text-slate-900">{p.count}</b> <span className="text-xs text-slate-400">· {stats.total ? Math.round((p.count / stats.total) * 100) : 0}%</span></span>
                    </div>
                    <div className="mt-1.5 h-2 rounded-full bg-slate-100 overflow-hidden"><div className="h-full rounded-full transition-all duration-700" style={{ width: `${(p.count / maxProc) * 100}%`, background: corProc(p.name) }} /></div>
                  </button>
                </li>
              ))}
            </ul>
            </>
          )}
        </Secao>

        <Secao icon={MapPin} titulo="Municípios" detalhe="De onde vêm os pacientes">
          {stats.municipios.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-400">Sem dados no período.</p>
          ) : (
            <ul className="space-y-3">
              {stats.municipios.slice(0, 8).map((m, i) => (
                <li key={m.nome}>
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-semibold text-slate-700 truncate flex items-center gap-2.5"><span className={cn("h-5 w-5 rounded-md grid place-items-center text-[10px] font-bold shrink-0", i === 0 ? "bg-orange-500 text-white" : "bg-slate-100 text-slate-500")}>{i + 1}</span>{m.nome}</span>
                    <span className="tabular-nums"><b className="text-slate-900">{m.qtd}</b> <span className="text-xs text-slate-400">· {stats.total ? Math.round((m.qtd / stats.total) * 100) : 0}%</span></span>
                  </div>
                  <div className="mt-1 h-2 rounded-full bg-slate-100 overflow-hidden"><div className="h-full rounded-full bg-orange-400 transition-all duration-700" style={{ width: `${(m.qtd / maxMun) * 100}%` }} /></div>
                </li>
              ))}
              {stats.municipios.length > 8 && <li className="text-xs text-slate-400 pt-1">+ {stats.municipios.length - 8} outros municípios</li>}
            </ul>
          )}
        </Secao>
      </div>

      {/* Detalhes do procedimento */}
      <Dialog open={isDetailsOpen} onOpenChange={setIsDetailsOpen}>
        <DialogContent className="sm:max-w-[560px] bg-white border-slate-200 p-0 overflow-hidden rounded-3xl">
          <div className="p-6 bg-indigo-50 border-b border-indigo-100 flex items-center gap-4">
            <div className="h-12 w-12 bg-white text-indigo-600 rounded-2xl grid place-items-center shadow-sm"><FlaskConical className="h-6 w-6" /></div>
            <div>
              <DialogTitle className="text-lg font-bold text-slate-800 uppercase leading-tight">{selectedProcDetails?.name}</DialogTitle>
              <DialogDescription className="text-xs font-semibold text-slate-500 mt-1">
                {selectedProcDetails?.count} exames em {rotuloPeriodo}
              </DialogDescription>
            </div>
          </div>
          <div className="p-5 max-h-[60vh] overflow-y-auto space-y-2">
            {selectedProcDetails?.subDetails.map((sub, idx) => (
              <div key={idx} className="flex items-center justify-between gap-3 px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl">
                <span className="text-xs font-bold text-slate-700 uppercase leading-snug">{sub.detailName}</span>
                <span className="h-8 min-w-8 px-2.5 bg-white border border-slate-200 rounded-lg grid place-items-center text-xs font-bold text-slate-800 tabular-nums">{sub.count}</span>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
