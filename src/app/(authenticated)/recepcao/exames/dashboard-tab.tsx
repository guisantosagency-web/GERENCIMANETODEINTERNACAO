"use client"

import { FaixaStatus } from "./blocos"
import { normalizarMunicipio } from "@/lib/municipio"
import { useState, useMemo, useEffect } from "react"
import { createBrowserClient } from "@supabase/ssr"
import {
  RefreshCw, CheckCircle2, CalendarX2, BarChart3, Activity, Users, Clock,
  MapPin, TrendingUp, FlaskConical, Calendar
} from "lucide-react"
import { format } from "date-fns"
import { ptBR } from "date-fns/locale"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Secao, Ranking, Evolucao, Vazio, Erro, Carregando, campoSelect, rotuloCampo } from "@/components/central-dashboards/ui"
import { Grade, Bloco, BarraFerramentas } from "@/components/pagina"
import { Listagem } from "@/components/listagem"
import { semPacienteTeste } from "@/lib/paciente-teste"
import { agrupamento, listarDias, type Periodo } from "@/lib/periodo"

const MONTHS_NAMES = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"
]

// Com a prop `periodoGlobal` (central de dashboards) o período vem de fora e os filtros próprios somem
export default function ExamesDashboardTab({ periodoGlobal }: { periodoGlobal?: Periodo } = {}) {
  const [mounted, setMounted] = useState(false)
  const [appointments, setAppointments] = useState<any[]>([])
  const [hoje, setHoje] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [erroCarga, setErroCarga] = useState(false)

  const [selectedDay, setSelectedDay] = useState<string | null>(null)
  const [selectedMonth, setSelectedMonth] = useState<string | null>(new Date().getMonth() + 1 + "")
  const [selectedYear, setSelectedYear] = useState<string | null>(new Date().getFullYear().toString())

  const supabase = useMemo(() => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!), [])

  const [isDetailsOpen, setIsDetailsOpen] = useState(false)
  const [selectedProcDetails, setSelectedProcDetails] = useState<{ name: string; count: number; subDetails: { detailName: string; count: number }[] } | null>(null)

  const loadData = async (year?: string | null, month?: string | null) => {
    setIsLoading(true)
    setErroCarga(false)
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
      const [{ data: appts, error }, { data: tod, error: erroHoje }] = await Promise.all([
        query,
        supabase.from("exam_appointments").select("status, patient_name, cpf").eq("exam_date", todayStr).neq("status", "cancelado"),
      ])
      if (!error && appts) setAppointments(semPacienteTeste(appts))
      setHoje(semPacienteTeste(tod || []))
      if (error || erroHoje) setErroCarga(true)
    } catch (e) {
      console.error(e)
      setErroCarga(true)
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
  if (isLoading) return <Carregando />
  if (erroCarga) return <Erro onTentar={() => loadData(selectedYear, selectedMonth)} />

  const rotuloPeriodo = periodoGlobal ? periodoGlobal.rotulo : selectedDay && selectedMonth
    ? `${selectedDay.padStart(2, "0")} de ${MONTHS_NAMES[parseInt(selectedMonth) - 1]} de ${selectedYear}`
    : selectedMonth ? `${MONTHS_NAMES[parseInt(selectedMonth) - 1]} de ${selectedYear}` : `Ano de ${selectedYear}`
  const mediaSerie = stats.serie.length ? stats.serie.reduce((a, s) => a + s.qtd, 0) / stats.serie.length : 0
  const eficiencia = stats.totalToday > 0 ? Math.round((stats.finishedToday / stats.totalToday) * 100) : 0
  const maxProc = Math.max(1, ...stats.procedures.map(p => p.count))
  const segmentosHoje = [
    { r: "Aguardando chegada", n: stats.aguardandoChegada, cor: "bg-input", icone: Calendar },
    { r: "Na fila", n: stats.inQueue, cor: "bg-amber-500", icone: Clock },
    { r: "Realizando", n: stats.realizando, cor: "bg-sky-600", icone: Activity },
    { r: "Finalizados", n: stats.finishedToday, cor: "bg-emerald-600", icone: CheckCircle2 },
    { r: "Faltas", n: stats.faltasToday, cor: "bg-destructive", icone: CalendarX2 },
  ]
  const pctDe = (n: number) => (stats.total ? Math.round((n / stats.total) * 100) : 0)

  return (
    <div className="space-y-4 pb-12">

      {/* FILTROS (somem na central: o período vem do topo) */}
      {!periodoGlobal && <BarraFerramentas className="max-md:rounded-3xl rounded-full py-2" fim={
        <Button variant="outline" onClick={() => { setSelectedDay(null); setSelectedMonth(new Date().getMonth() + 1 + ""); setSelectedYear(new Date().getFullYear().toString()) }} className="border-input" title="Voltar para o mês atual">
          <RefreshCw aria-hidden className="h-4 w-4" /> Mês atual
        </Button>
      }>
        <label className={rotuloCampo}>Ano
          <select value={selectedYear || ""} onChange={e => { setSelectedYear(e.target.value); setSelectedDay(null) }} className={cn(campoSelect, "rounded-full")}>
            {availableYears.map(y => <option key={y} value={y}>{y}</option>)}
          </select></label>
        <label className={rotuloCampo}>Mês
          <select value={selectedMonth || ""} onChange={e => { setSelectedMonth(e.target.value || null); setSelectedDay(null) }} className={cn(campoSelect, "rounded-full")}>
            <option value="">Todos os meses</option>
            {MONTHS_NAMES.map((m, i) => <option key={m} value={i + 1 + ""}>{m}</option>)}
          </select></label>
        <label className={rotuloCampo}>Dia
          <select value={selectedDay || ""} onChange={e => setSelectedDay(e.target.value || null)} disabled={!selectedMonth} className={cn(campoSelect, "rounded-full disabled:opacity-50 disabled:cursor-not-allowed")}>
            <option value="">Todos os dias</option>
            {daysInMonth.map(d => <option key={d} value={d}>{d.padStart(2, "0")}</option>)}
          </select></label>
      </BarraFerramentas>}

      {/* LINHA 1: números do período, todos na mesma faixa */}
      <FaixaStatus titulo="Comparecimento no período" itens={[
        { rotulo: "Exames", valor: stats.total, detalhe: "agendados no período", icon: Activity },
        { rotulo: "Pacientes", valor: stats.uniquePatients, detalhe: "pessoas diferentes", icon: Users },
        { rotulo: "Presenças", valor: stats.presencas, detalhe: `${stats.presRate.toFixed(0)}% compareceram`, icon: CheckCircle2 },
        { rotulo: "Faltas", valor: stats.faltas, detalhe: "não compareceram", icon: CalendarX2 },
        { rotulo: "Absenteísmo", valor: `${stats.absRate.toFixed(1)}%`, detalhe: "faltas entre os que já passaram", icon: BarChart3 },
      ]} />

      {/* LINHA 2: evolução e hoje, com a mesma altura */}
      <Grade className="items-stretch">
        <div className="col-span-12 xl:col-span-9 min-w-0">
          {stats.total === 0 ? (
            <Vazio dica={`Nenhum exame em ${rotuloPeriodo}.`} />
          ) : (
            <Secao icon={TrendingUp} titulo={stats.serieTitulo} detalhe={mediaSerie > 0 ? `${rotuloPeriodo} · média ${mediaSerie.toFixed(1)}` : rotuloPeriodo} className="h-full flex flex-col">
              <Evolucao serie={stats.serie} />
            </Secao>
          )}
        </div>
        <div className="col-span-12 xl:col-span-3 min-w-0">
      <Secao icon={Clock} titulo="Hoje" className="h-full" detalhe={format(new Date(), "EEEE, dd 'de' MMMM", { locale: ptBR })}>
        <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
          <p><span className="text-6xl font-semibold tabular-nums leading-none">{stats.totalToday}</span> <span className="text-xs text-muted-foreground">agendamentos hoje</span></p>
          <p className="text-sm text-muted-foreground tabular-nums">{eficiencia}% finalizados</p>
        </div>
        <div aria-hidden className="mt-3 h-2 rounded-full bg-muted overflow-hidden flex">
          {stats.totalToday > 0 && segmentosHoje.filter(s => s.n > 0).map(s => <div key={s.r} className={cn("h-full", s.cor)} style={{ width: `${(s.n / stats.totalToday) * 100}%` }} title={`${s.r}: ${s.n}`} />)}
        </div>
        <ul className="mt-3 grid grid-cols-1 gap-y-2">
          {segmentosHoje.map(s => (
            <li key={s.r} className="flex items-center justify-between gap-2 text-sm">
              <span className="flex items-center gap-2 text-secondary-foreground"><span aria-hidden className={cn("h-2.5 w-2.5 rounded-full", s.cor)} /><s.icone aria-hidden className="h-4 w-4 text-muted-foreground" />{s.r}</span>
              <b className="font-semibold tabular-nums">{s.n}</b>
            </li>
          ))}
        </ul>
      </Secao>
        </div>
      </Grade>

      {/* LINHA 3: procedimentos + municípios */}
      {stats.total > 0 && (
        <Grade>
          <Bloco largura={8}>
        <Secao icon={FlaskConical} titulo="Procedimentos" detalhe="Clique em um exame para ver as especificações">
          <Listagem<(typeof stats.procedures)[number]>
            rotulo="Procedimentos"
            tituloNome="Procedimento"
            ordenarPorNome
            itens={stats.procedures}
            chave={p => p.name}
            nome={p => p.name}
            meta={p => `${p.subDetails.length} ${p.subDetails.length === 1 ? "tipo" : "tipos"}`}
            colunas={[
              { id: "exames", titulo: "Exames", valor: p => p.count, celula: p => (
                <>
                  <b className="font-semibold">{p.count}</b>
                  <span aria-hidden className="mt-1 block h-1.5 w-full max-w-40 rounded-full bg-muted overflow-hidden"><span className="block h-full rounded-full bg-chart" style={{ width: `${(p.count / maxProc) * 100}%` }} /></span>
                </>
              ) },
              { id: "pct", titulo: "Participação", alinhar: "direita", valor: p => p.count, celula: p => `${pctDe(p.count)}%` },
            ]}
            onAbrir={p => { setSelectedProcDetails(p); setIsDetailsOpen(true) }}
            alturaMaxima={null}
            vazio={{ titulo: "Nenhum exame encontrado no filtro." }}
          />
        </Secao>
          </Bloco>
          <Bloco largura={4} className="md:col-span-12">
        <Secao icon={MapPin} titulo="Municípios" detalhe="De onde vêm os pacientes">
          <Ranking itens={stats.municipios.slice(0, 8)} />
          {stats.municipios.length > 8 && <p className="mt-3 text-xs text-muted-foreground">+ {stats.municipios.length - 8} outros municípios</p>}
        </Secao>
          </Bloco>
        </Grade>
      )}

      {/* Detalhes do procedimento */}
      <Dialog open={isDetailsOpen} onOpenChange={setIsDetailsOpen}>
        <DialogContent className="sm:max-w-[560px] bg-card p-0 gap-0 overflow-hidden rounded-xl">
          <div className="px-5 py-4 pr-12 border-b">
            <DialogTitle className="flex items-center gap-2 text-base font-semibold leading-tight"><FlaskConical aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground" />{selectedProcDetails?.name}</DialogTitle>
            <DialogDescription className="text-xs mt-1">
              {selectedProcDetails?.count} exames em {rotuloPeriodo}
            </DialogDescription>
          </div>
          <div className="p-4 max-h-[70vh] overflow-y-auto">
            <Listagem<{ detailName: string; count: number }>
              rotulo={`Especificações de ${selectedProcDetails?.name ?? "procedimento"}`}
              tituloNome="Especificação"
              ordenarPorNome
              itens={selectedProcDetails?.subDetails ?? []}
              chave={s => s.detailName}
              nome={s => s.detailName}
              colunas={[{ id: "qtd", titulo: "Exames", alinhar: "direita", valor: s => s.count, celula: s => <b className="font-semibold">{s.count}</b> }]}
              alturaMaxima={null}
            />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
