"use client"

import { useMemo, useState } from "react"
import { ehPacienteTeste } from "@/lib/paciente-teste"
import { dentroDoPeriodo, paraIsoData, type Periodo as PeriodoGlobal } from "@/lib/periodo"
import { format } from "date-fns"
import {
  Baby, Home, Database, CalendarCheck, Users, UserCog, Stethoscope,
  Search, X, Trophy, MapPin, ArrowRight, ChevronDown, ChevronUp,
} from "lucide-react"
import { useAuth } from "@/lib/auth-context"
import { cn } from "@/lib/utils"

// Visão geral do Admin: indicadores, ranking por recepcionista e cidades de origem.
// Tudo responde ao período escolhido e, se houver, à recepcionista selecionada no ranking.

type Periodo = "tudo" | "30" | "7" | "hoje"

const PERIODOS: { value: Periodo; label: string }[] = [
  { value: "tudo", label: "Tudo" },
  { value: "30", label: "30 dias" },
  { value: "7", label: "7 dias" },
  { value: "hoje", label: "Hoje" },
]

const TOP_INICIAL = 10

// "ANA AMÉLIA", "Ana Amelia " e "ANA  AMELIA" contam como a mesma pessoa
export function chaveNome(nome?: string | null) {
  const n = (nome || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toUpperCase()
  return n || "NÃO INFORMADO"
}

// Datas das internações vêm como "dd/mm/aaaa" ou "dd.mm.aa"
function parseData(data?: string | null): Date | null {
  if (!data) return null
  const partes = data.trim().split(/[./-]/)
  if (partes.length < 3) return null
  const [d, m, a] = partes.map(p => Number.parseInt(p, 10))
  if (!d || !m || Number.isNaN(a)) return null
  const ano = a < 100 ? 2000 + a : a
  const dt = new Date(ano, m - 1, d)
  return Number.isNaN(dt.getTime()) ? null : dt
}

function pct(parte: number, total: number) {
  return total > 0 ? Math.round((parte / total) * 100) : 0
}

type Agrupado = { chave: string; nome: string; total: number }

// Conta por chave normalizada; o nome exibido é a grafia mais usada
function agrupar<T>(itens: T[], campo: (i: T) => string | null | undefined): Agrupado[] {
  const mapa = new Map<string, { total: number; grafias: Map<string, number> }>()
  for (const i of itens) {
    const original = (campo(i) || "").replace(/\s+/g, " ").trim().toUpperCase() || "NÃO INFORMADO"
    const chave = chaveNome(original)
    const g = mapa.get(chave) || { total: 0, grafias: new Map() }
    g.total++
    g.grafias.set(original, (g.grafias.get(original) || 0) + 1)
    mapa.set(chave, g)
  }
  return [...mapa.entries()]
    .map(([chave, g]) => ({
      chave,
      total: g.total,
      nome: [...g.grafias.entries()].sort((a, b) => b[1] - a[1])[0][0],
    }))
    .sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome))
}

export function AdminDashboard({ onAbrirEquipe, periodoGlobal }: { onAbrirEquipe?: () => void; periodoGlobal?: PeriodoGlobal }) {
  const { patients: todosPacientes, doctors, receptionists, consultations: todasConsultas } = useAuth()
  // Paciente de teste nunca entra nos indicadores
  const patients = useMemo(() => todosPacientes.filter(p => !ehPacienteTeste(p.paciente, p.cpf)), [todosPacientes])
  const consultations = useMemo(() => todasConsultas.filter(c => !ehPacienteTeste(c.patient_name, c.cpf)), [todasConsultas])

  const [periodo, setPeriodo] = useState<Periodo>("tudo")
  const [selecionada, setSelecionada] = useState<string | null>(null)
  const [busca, setBusca] = useState("")
  const [verTodas, setVerTodas] = useState(false)

  // Internações do período escolhido
  const noPeriodo = useMemo(() => {
    if (periodoGlobal) return patients.filter(p => dentroDoPeriodo(paraIsoData(p.data), periodoGlobal))
    if (periodo === "tudo") return patients
    const hoje = new Date()
    hoje.setHours(0, 0, 0, 0)
    const dias = periodo === "hoje" ? 0 : Number(periodo) - 1
    const inicio = new Date(hoje.getTime() - dias * 86400000)
    return patients.filter(p => {
      const d = parseData(p.data)
      return !!d && d >= inicio
    })
  }, [patients, periodo, periodoGlobal])

  const ranking = useMemo(() => agrupar(noPeriodo, p => p.recepcionista), [noPeriodo])
  const nomeSelecionada = ranking.find(r => r.chave === selecionada)?.nome

  // Base dos indicadores e das cidades: período + recepcionista selecionada
  const base = useMemo(
    () => (selecionada ? noPeriodo.filter(p => chaveNome(p.recepcionista) === selecionada) : noPeriodo),
    [noPeriodo, selecionada],
  )

  const indicadores = useMemo(() => {
    let criancas = 0
    let residencia = 0
    for (const p of base) {
      const idade = Number.parseInt(p.idade)
      if (!Number.isNaN(idade) && idade >= 0 && idade <= 13) criancas++
      const proc = chaveNome(p.procedencia)
      if (p.isResidencia || proc === "RESIDENCIA") residencia++
    }
    return { total: base.length, criancas, residencia }
  }, [base])

  const cidades = useMemo(() => agrupar(base, p => p.cidadeOrigem).slice(0, 8), [base])

  const consultasHoje = useMemo(() => {
    const hoje = format(new Date(), "yyyy-MM-dd")
    const lista = consultations.filter(c => c.date === hoje)
    return {
      total: lista.length,
      presentes: lista.filter(c => c.status === "Presente").length,
      atendidas: lista.filter(c => c.status === "Atendido" || c.status === "Finalizado").length,
    }
  }, [consultations])

  const rankingFiltrado = useMemo(() => {
    const termo = chaveNome(busca)
    return busca.trim() ? ranking.filter(r => r.chave.includes(termo)) : ranking
  }, [ranking, busca])
  const rankingVisivel = verTodas || busca.trim() ? rankingFiltrado : rankingFiltrado.slice(0, TOP_INICIAL)
  const maiorRanking = ranking[0]?.total || 1
  const totalPeriodo = noPeriodo.length
  const maiorCidade = cidades[0]?.total || 1

  const rotuloPeriodo = periodoGlobal ? periodoGlobal.rotulo.toLowerCase() : PERIODOS.find(p => p.value === periodo)!.label.toLowerCase()

  return (
    <div className="space-y-6">
      {/* Barra de filtros */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-foreground">Visão geral</h2>
          <p className="text-sm text-muted-foreground">
            {selecionada ? (
              <>Mostrando os registros de <span className="font-semibold text-foreground">{nomeSelecionada}</span></>
            ) : (
              <>Internações registradas · {!periodoGlobal && periodo === "tudo" ? "todo o período" : rotuloPeriodo}</>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {selecionada && (
            <button
              onClick={() => setSelecionada(null)}
              className="inline-flex items-center gap-1.5 h-9 pl-3 pr-2 rounded-xl bg-primary/10 text-primary text-xs font-bold hover:bg-primary/15 transition-colors"
            >
              {nomeSelecionada}
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          {!periodoGlobal && <div className="inline-flex p-1 rounded-xl bg-card border border-border/60 shadow-sm" role="tablist" aria-label="Período">
            {PERIODOS.map(p => (
              <button
                key={p.value}
                role="tab"
                aria-selected={periodo === p.value}
                onClick={() => setPeriodo(p.value)}
                className={cn(
                  "h-7 px-3 rounded-lg text-xs font-semibold transition-all",
                  periodo === p.value ? "bg-primary text-white shadow-sm" : "text-muted-foreground hover:text-foreground hover:bg-accent/50",
                )}
              >
                {p.label}
              </button>
            ))}
          </div>}
        </div>
      </div>

      {/* Indicadores principais */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Indicador
          icone={Database}
          cor="primary"
          titulo="Internações"
          valor={indicadores.total}
          detalhe={selecionada ? `${pct(indicadores.total, totalPeriodo)}% do período` : !periodoGlobal && periodo === "tudo" ? "registros carregados" : periodoGlobal ? rotuloPeriodo : `nos últimos ${rotuloPeriodo}`}
        />
        <Indicador
          icone={Baby}
          cor="pink"
          titulo="Crianças (0–13)"
          valor={indicadores.criancas}
          detalhe={`${pct(indicadores.criancas, indicadores.total)}% das internações`}
          barra={pct(indicadores.criancas, indicadores.total)}
        />
        <Indicador
          icone={Home}
          cor="violet"
          titulo="Residência"
          valor={indicadores.residencia}
          detalhe={`${pct(indicadores.residencia, indicadores.total)}% das internações`}
          barra={pct(indicadores.residencia, indicadores.total)}
        />
        <Indicador
          icone={CalendarCheck}
          cor="emerald"
          titulo="Consultas hoje"
          valor={consultasHoje.total}
          detalhe={`${consultasHoje.presentes} aguardando · ${consultasHoje.atendidas} atendidas`}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Ranking por recepcionista */}
        <section className="lg:col-span-2 rounded-2xl bg-card border border-border/60 shadow-card">
          <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-5 border-b border-border/50">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-xl bg-primary/10">
                <Trophy className="h-4 w-4 text-primary" />
              </div>
              <div>
                <h3 className="font-bold text-foreground leading-tight">Registros por recepcionista</h3>
                <p className="text-xs text-muted-foreground">Clique em um nome para filtrar o painel</p>
              </div>
            </div>
            <div className="relative sm:w-56">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input
                value={busca}
                onChange={e => setBusca(e.target.value)}
                placeholder="Buscar recepcionista"
                className="w-full h-9 pl-9 pr-8 rounded-xl bg-accent/30 border border-border/50 text-sm outline-none focus:border-primary/50 focus:bg-card transition-colors"
              />
              {busca && (
                <button onClick={() => setBusca("")} aria-label="Limpar busca" className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground">
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </header>

          <div className="p-2">
            {rankingVisivel.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                {ranking.length === 0 ? "Nenhuma internação neste período." : "Nenhuma recepcionista encontrada."}
              </p>
            ) : (
              <ol className="divide-y divide-border/40">
                {rankingVisivel.map(r => {
                  const posicao = ranking.indexOf(r) + 1
                  const ativa = selecionada === r.chave
                  const apagada = !!selecionada && !ativa
                  return (
                    <li key={r.chave}>
                      <button
                        onClick={() => setSelecionada(ativa ? null : r.chave)}
                        aria-pressed={ativa}
                        className={cn(
                          "group w-full grid grid-cols-[2rem_minmax(0,11rem)_1fr_auto] items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-all",
                          ativa ? "bg-primary/10" : "hover:bg-accent/40",
                          apagada && "opacity-45 hover:opacity-100",
                        )}
                      >
                        <span
                          className={cn(
                            "h-7 w-7 rounded-lg grid place-items-center text-xs font-bold tabular-nums",
                            posicao <= 3 ? "bg-primary text-white" : "bg-accent/60 text-muted-foreground",
                          )}
                        >
                          {posicao}
                        </span>
                        <span className="truncate text-sm font-semibold text-foreground" title={r.nome}>{r.nome}</span>
                        <span className="h-2 rounded-full bg-accent/60 overflow-hidden">
                          <span
                            className={cn("block h-full rounded-full transition-all duration-500", ativa ? "bg-primary" : "bg-primary/70 group-hover:bg-primary")}
                            style={{ width: `${Math.max(2, (r.total / maiorRanking) * 100)}%` }}
                          />
                        </span>
                        <span className="flex items-baseline gap-2 justify-end min-w-[5.5rem]">
                          <span className="text-sm font-bold text-foreground tabular-nums">{r.total}</span>
                          <span className="text-xs text-muted-foreground tabular-nums w-9 text-right">{pct(r.total, totalPeriodo)}%</span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ol>
            )}

            {!busca.trim() && ranking.length > TOP_INICIAL && (
              <button
                onClick={() => setVerTodas(v => !v)}
                className="w-full mt-1 py-2.5 rounded-xl text-xs font-semibold text-primary hover:bg-primary/5 inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                {verTodas ? <>Mostrar só as {TOP_INICIAL} primeiras <ChevronUp className="h-3.5 w-3.5" /></> : <>Ver todas ({ranking.length}) <ChevronDown className="h-3.5 w-3.5" /></>}
              </button>
            )}
          </div>
        </section>

        <div className="flex flex-col gap-4">
          {/* Cidades de origem */}
          <section className="rounded-2xl bg-card border border-border/60 shadow-card">
            <header className="flex items-center gap-3 p-5 border-b border-border/50">
              <div className="p-2 rounded-xl bg-primary/10">
                <MapPin className="h-4 w-4 text-primary" />
              </div>
              <div>
                <h3 className="font-bold text-foreground leading-tight">Cidades de origem</h3>
                <p className="text-xs text-muted-foreground">As 8 com mais internações</p>
              </div>
            </header>
            <ul className="p-5 space-y-3.5">
              {cidades.length === 0 && <li className="text-sm text-muted-foreground text-center py-4">Sem dados no período.</li>}
              {cidades.map(c => (
                <li key={c.chave} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="truncate font-medium text-foreground" title={c.nome}>{c.nome}</span>
                    <span className="tabular-nums text-muted-foreground shrink-0">
                      <span className="font-bold text-foreground">{c.total}</span> · {pct(c.total, indicadores.total)}%
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-accent/60 overflow-hidden">
                    <div className="h-full rounded-full bg-primary/70 transition-all duration-500" style={{ width: `${(c.total / maiorCidade) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {/* Equipe */}
          <section className="rounded-2xl bg-card border border-border/60 shadow-card p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-foreground">Equipe</h3>
              {onAbrirEquipe && (
                <button onClick={onAbrirEquipe} className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
                  Gerenciar <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2">
              <MiniNumero icone={Users} rotulo="Usuários" valor={receptionists.length + 1} />
              <MiniNumero icone={UserCog} rotulo="Recepção" valor={receptionists.length} />
              <MiniNumero icone={Stethoscope} rotulo="Médicos" valor={doctors.length} />
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}

const CORES = {
  primary: { fundo: "bg-primary/10", texto: "text-primary", barra: "bg-primary" },
  pink: { fundo: "bg-pink-500/10", texto: "text-pink-500", barra: "bg-pink-500" },
  violet: { fundo: "bg-violet-500/10", texto: "text-violet-500", barra: "bg-violet-500" },
  emerald: { fundo: "bg-emerald-500/10", texto: "text-emerald-600", barra: "bg-emerald-500" },
} as const

function Indicador({
  icone: Icone, cor, titulo, valor, detalhe, barra,
}: {
  icone: React.ElementType
  cor: keyof typeof CORES
  titulo: string
  valor: number
  detalhe: string
  barra?: number
}) {
  const c = CORES[cor]
  return (
    <div className="group p-5 rounded-2xl bg-card border border-border/60 shadow-card hover:shadow-card-hover hover:-translate-y-0.5 transition-all duration-300">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-muted-foreground">{titulo}</p>
        <div className={cn("p-2 rounded-xl transition-transform group-hover:scale-110", c.fundo)}>
          <Icone className={cn("h-4 w-4", c.texto)} />
        </div>
      </div>
      <p className="text-3xl font-bold text-foreground tabular-nums mt-2">{valor.toLocaleString("pt-BR")}</p>
      {barra !== undefined && (
        <div className="h-1.5 rounded-full bg-accent/60 overflow-hidden mt-3">
          <div className={cn("h-full rounded-full transition-all duration-500", c.barra)} style={{ width: `${barra}%` }} />
        </div>
      )}
      <p className="text-xs text-muted-foreground mt-2">{detalhe}</p>
    </div>
  )
}

function MiniNumero({ icone: Icone, rotulo, valor }: { icone: React.ElementType; rotulo: string; valor: number }) {
  return (
    <div className="rounded-xl bg-accent/30 p-3 text-center">
      <Icone className="h-4 w-4 text-muted-foreground mx-auto" />
      <p className="text-xl font-bold text-foreground tabular-nums mt-1">{valor}</p>
      <p className="text-[11px] text-muted-foreground">{rotulo}</p>
    </div>
  )
}
