"use client"

import { useProducao } from "@/lib/producao"
import { useMemo, useState } from "react"
import { ehPacienteTeste } from "@/lib/paciente-teste"
import { dentroDoPeriodo, paraIsoData, type Periodo as PeriodoGlobal } from "@/lib/periodo"
import { format } from "date-fns"
import { Baby, Home, ArrowRight, ChevronDown, ChevronUp, MapPin } from "lucide-react"
import { useAuth } from "@/lib/auth-context"
import { cn } from "@/lib/utils"
import { Evolucao, FOCO, Secao, montarSerie } from "@/components/central-dashboards/ui"
import { Bloco, Grade, ICONES } from "@/components/pagina"
import { FaixaStatus, rolarPara } from "@/components/central-dashboards/painel-internacoes"
import { Listagem } from "@/components/listagem"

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
  const { patients: todosPacientes, doctors, receptionists, consultations: todasConsultas, isLoading } = useAuth()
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

  // Produtividade: internações mais exames, consultas/retornos e entregas, no mesmo período
  const producao = useProducao()
  const atividades = useMemo(() => {
    const hoje = new Date()
    const inicio = format(new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - (periodo === "hoje" || periodo === "tudo" ? 0 : Number(periodo) - 1)), "yyyy-MM-dd")
    const outras = producao.itens.filter(i => periodoGlobal ? dentroDoPeriodo(i.data, periodoGlobal) : periodo === "tudo" || i.data >= inicio)
    return [...noPeriodo.map(p => ({ nome: p.recepcionista, modulo: "Internações" })), ...outras]
  }, [noPeriodo, producao.itens, periodo, periodoGlobal])
  const ranking = useMemo(() => agrupar(atividades, a => a.nome), [atividades])
  const porModulo = useMemo(() => {
    const m = new Map<string, Record<string, number>>()
    for (const a of atividades) {
      const c = chaveNome(a.nome), atual = m.get(c) || {}
      atual[a.modulo] = (atual[a.modulo] || 0) + 1
      m.set(c, atual)
    }
    return m
  }, [atividades])
  const detalhar = (chave: string) => Object.entries(porModulo.get(chave) || {}).map(([modulo, n]) => `${modulo} ${n}`).join(" · ")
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

  // Evolução das internações da base atual: por dia até 31 dias de intervalo, senão por mês
  const evolucao = useMemo(() => {
    const isos = base.map(p => ({ data: paraIsoData(p.data) || "" })).filter(r => /^\d{4}-\d{2}-\d{2}/.test(r.data))
    if (isos.length === 0) return { modo: "dia" as const, serie: [] }
    const datas = isos.map(r => r.data.slice(0, 10)).sort()
    const fim = new Date(`${datas[datas.length - 1]}T12:00:00`)
    const dias: string[] = []
    for (const d = new Date(`${datas[0]}T12:00:00`); d <= fim && dias.length <= 31; d.setDate(d.getDate() + 1)) dias.push(format(d, "yyyy-MM-dd"))
    const modo = dias.length > 31 ? ("mes" as const) : ("dia" as const)
    const serie = montarSerie(isos, modo, dias)
    return { modo, serie: modo === "mes" ? serie.slice(-12) : serie }
  }, [base])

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
    <Grade className="items-stretch">
      <Bloco largura={12}>
        <FaixaStatus rotulo="Visão geral" itens={[
          { titulo: "Internações", valor: numero(indicadores.total), detalhe: selecionada ? `${pct(indicadores.total, totalPeriodo)}% do período` : "registros no período", icon: ICONES.internacoes, onAbrir: rolarPara("ranking-recepcao"), rotuloAcao: "Ver registros por recepcionista" },
          { titulo: "Crianças (0–13)", valor: numero(indicadores.criancas), detalhe: "das internações", icon: Baby, pct: pct(indicadores.criancas, indicadores.total) },
          { titulo: "Residência", valor: numero(indicadores.residencia), detalhe: "das internações", icon: Home, pct: pct(indicadores.residencia, indicadores.total) },
          { titulo: "Consultas hoje", valor: numero(consultasHoje.total), detalhe: `${consultasHoje.presentes} aguardando · ${consultasHoje.atendidas} atendidas`, icon: ICONES.consulta },
        ]} />
      </Bloco>
      <Bloco largura={8} className="md:col-span-12">
        <Secao
          className="h-full flex flex-col"
          icon={ICONES.grafico}
          titulo="Evolução das internações"
          detalhe={`${evolucao.modo === "mes" ? "Por mês" : "Por dia"} · ${selecionada ? `registros de ${nomeSelecionada}` : !periodoGlobal && periodo === "tudo" ? "todo o período" : rotuloPeriodo}`}
          acao={
            <div className="flex flex-wrap items-center gap-2">
          {selecionada && (
            <button
              type="button"
              onClick={() => setSelecionada(null)}
              aria-label={`Remover filtro ${nomeSelecionada}`}
              className={cn("inline-flex items-center gap-1.5 h-9 pl-3 pr-2 rounded-full bg-brand-soft text-brand-strong text-sm font-medium", FOCO)}
            >
              {nomeSelecionada}
              <ICONES.fechar className="h-3.5 w-3.5" />
            </button>
          )}
          {!periodoGlobal && <div className="flex flex-wrap gap-1 p-1 rounded-full max-sm:rounded-2xl bg-muted" role="group" aria-label="Período">
            {PERIODOS.map(p => (
              <button
                key={p.value}
                type="button"
                aria-pressed={periodo === p.value}
                onClick={() => setPeriodo(p.value)}
                className={cn(
                  "h-8 px-3 rounded-full text-sm transition-colors duration-150", FOCO,
                  periodo === p.value ? "bg-card text-foreground font-semibold shadow-xs" : "text-secondary-foreground font-medium hover:text-foreground",
                )}
              >
                {p.label}
              </button>
            ))}
          </div>}
            </div>
          }
        >
          <Evolucao serie={evolucao.serie} />
        </Secao>
      </Bloco>
      <Bloco largura={4} className="md:col-span-12">
          <Secao icon={MapPin} titulo="Cidades de origem" detalhe="As 8 com mais internações" className="h-full">
            <ul className="space-y-3">
              {cidades.length === 0 && <li className="text-sm text-muted-foreground text-center py-4">Sem dados no período.</li>}
              {cidades.map(c => (
                <li key={c.chave} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="truncate font-medium text-foreground" title={c.nome}>{c.nome}</span>
                    <span className="tabular-nums text-muted-foreground shrink-0">
                      <span className="font-semibold text-foreground">{c.total}</span> · {pct(c.total, indicadores.total)}%
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                    <div className="h-full rounded-full bg-chart" style={{ width: `${(c.total / maiorCidade) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </Secao>
      </Bloco>
      <Bloco largura={12}>
        <div id="ranking-recepcao" className="scroll-mt-24 overflow-hidden rounded-3xl border border-border/60 bg-card">
          <div className="flex flex-wrap items-center justify-between gap-3 p-5">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-foreground">Produtividade por recepcionista</h2>
              <p className="text-xs text-muted-foreground">Soma de internações, exames, consultas, retornos e entregas{producao.erro ? " · não foi possível ler exames e consultas" : producao.semNome > 0 ? ` · ${producao.semNome.toLocaleString("pt-BR")} registros antigos sem nome ficam de fora` : ""}</p>
            </div>
              <div className="relative w-full sm:w-56">
                <ICONES.buscar aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <input
                  value={busca}
                  onChange={e => setBusca(e.target.value)}
                  placeholder="Buscar recepcionista"
                  aria-label="Buscar recepcionista"
                  className={cn("w-full h-10 pl-9 pr-9 rounded-full bg-muted border border-transparent text-sm", FOCO)}
                />
                {busca && (
                  <button type="button" onClick={() => setBusca("")} aria-label="Limpar busca" className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-muted-foreground hover:text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <ICONES.fechar className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
          </div>


          <Listagem
            className="rounded-none border-0 border-t"
            rotulo="Registros por recepcionista"
            tituloNome="Recepcionista"
            ordenarPorNome
            itens={rankingVisivel}
            chave={r => r.chave}
            nome={r => r.nome}
            meta={r => `${ranking.indexOf(r) + 1}º · ${detalhar(r.chave)}`}
            colunas={[
              { id: "total", titulo: "Registros", alinhar: "direita", valor: r => r.total, celula: r => <span className="font-semibold text-foreground">{r.total}</span> },
              {
                id: "parte", titulo: "Participação", valor: r => r.total,
                celula: r => (
                  <div className="flex items-center gap-2">
                    <span aria-hidden className="h-1.5 w-24 rounded-full bg-muted overflow-hidden">
                      <span className="block h-full rounded-full bg-chart" style={{ width: `${Math.max(2, (r.total / maiorRanking) * 100)}%` }} />
                    </span>
                    <span className="text-xs text-muted-foreground">{pct(r.total, atividades.length)}%</span>
                  </div>
                ),
              },
            ]}
            onAbrir={r => setSelecionada(selecionada === r.chave ? null : r.chave)}
            selecionado={selecionada}
            carregando={isLoading}
            alturaMaxima={null}
            vazio={{
              titulo: ranking.length === 0 ? "Nenhum registro neste período" : "Nenhuma recepcionista encontrada",
              icon: ICONES.ranking,
              filtros: busca.trim() ? [`Busca: ${busca}`] : [],
              acao: busca ? { rotulo: "Limpar busca", onClick: () => setBusca("") } : undefined,
            }}
          />

          {!busca.trim() && ranking.length > TOP_INICIAL && (
            <button
              type="button"
              onClick={() => setVerTodas(v => !v)}
              aria-expanded={verTodas}
              className={cn("w-full py-3 border-t bg-card text-sm font-medium text-brand-strong hover:bg-muted inline-flex items-center justify-center gap-1.5 transition-colors duration-150", FOCO)}
            >
              {verTodas ? <>Mostrar só as {TOP_INICIAL} primeiras <ChevronUp className="h-3.5 w-3.5" /></> : <>Ver todas ({ranking.length}) <ChevronDown className="h-3.5 w-3.5" /></>}
            </button>
          )}
        </div>
      </Bloco>
      <Bloco largura={12}>
          <Secao
            icon={ICONES.pacientes}
            titulo="Equipe"
            acao={onAbrirEquipe && (
              <button type="button" onClick={onAbrirEquipe} aria-label="Gerenciar equipe" title="Gerenciar equipe" className={cn("h-9 px-3 inline-flex items-center gap-1.5 rounded-full bg-muted text-sm font-medium text-brand-strong hover:bg-brand-soft", FOCO)}>
                Gerenciar <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <MiniNumero icone={ICONES.recepcionista} rotulo="Usuários" valor={receptionists.length + 1} />
              <MiniNumero icone={ICONES.recepcionista} rotulo="Recepção" valor={receptionists.length} />
              <MiniNumero icone={ICONES.medico} rotulo="Médicos" valor={doctors.length} />
            </div>
          </Secao>
      </Bloco>
    </Grade>
  )
}

// Zero segue como número para o cartão aparecer atenuado
const numero = (v: number) => (v === 0 ? 0 : v.toLocaleString("pt-BR"))

function MiniNumero({ icone: Icone, rotulo, valor }: { icone: React.ElementType; rotulo: string; valor: number }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-muted/60 p-3 min-w-0">
      <Icone aria-hidden className="h-5 w-5 shrink-0 text-muted-foreground" />
      <p className="flex-1 min-w-0 text-sm font-medium text-secondary-foreground">{rotulo}</p>
      <p className="text-xl font-semibold text-foreground tabular-nums">{valor}</p>
    </div>
  )
}
