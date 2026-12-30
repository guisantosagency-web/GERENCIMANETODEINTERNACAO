"use client"

import { useState, useEffect, useMemo } from "react"
import { createBrowserClient } from "@supabase/ssr"
import { format } from "date-fns"
import { ehPacienteTeste } from "@/lib/paciente-teste"
import { dentroDoPeriodo, type Periodo } from "@/lib/periodo"
import { TrendingUp } from "lucide-react"
import { Bloco, EstadoVazio, Grade, ICONES } from "@/components/pagina"
import { Secao, Ranking, Carregando, Evolucao, montarSerie, FOCO, campoSelect, rotuloCampo } from "@/components/central-dashboards/ui"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { FaixaStatus } from "./faixa"

export default function DashboardTab({ periodoGlobal }: { periodoGlobal?: Periodo } = {}) {
  const supabase = useMemo(() => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!), [])
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState<any[]>([])
  const [erro, setErro] = useState(false)
  
  const [filter, setFilter] = useState({
    year: new Date().getFullYear(),
    month: new Date().getMonth() + 1,
    day: new Date().getDate(),
    period: 'day' as 'day' | 'month' | 'year'
  })

  useEffect(() => {
    fetchData()
  }, [])

  const fetchData = async () => {
    setLoading(true)
    setErro(false)
    try {
      const { data: records, error } = await supabase.from("surgery_triage").select("*")
      if (error) setErro(true)
      else setData((records || []).filter((r: any) => !ehPacienteTeste(r.patient_name, r.cpf)))
    } catch {
      setErro(true)
    } finally {
      setLoading(false)
    }
  }

  // Filtered indicators
  const stats = useMemo(() => {
    const filtered = data.filter(r => {
      if (periodoGlobal) return dentroDoPeriodo(r.created_at ? format(new Date(r.created_at), "yyyy-MM-dd") : "", periodoGlobal)
      const d = new Date(r.created_at)
      if (filter.period === 'day') {
        return d.getFullYear() === filter.year && (d.getMonth() + 1) === filter.month && d.getDate() === filter.day
      } else if (filter.period === 'month') {
        return d.getFullYear() === filter.year && (d.getMonth() + 1) === filter.month
      }
      return d.getFullYear() === filter.year
    })

    const total = filtered.length
    const launched = filtered.filter(r => r.is_launched).length
    const pending = total - launched
    const rate = total > 0 ? (launched / total) * 100 : 0

    // Count exams from checklist_data
    const examCounts: Record<string, number> = {}
    filtered.forEach(r => {
      if (r.checklist_data) {
        Object.entries(r.checklist_data).forEach(([key, val]: [string, any]) => {
          if (val && val.sim) {
            examCounts[key] = (examCounts[key] || 0) + 1
          }
        })
      }
    })

    // Série dos registros já carregados (só apresentação)
    const modo = periodoGlobal ? "mes" : filter.period === 'day' ? "hora" : filter.period === 'month' ? "dia" : "mes"
    const dias = modo === "dia"
      ? Array.from({ length: new Date(filter.year, filter.month, 0).getDate() }, (_, i) => format(new Date(filter.year, filter.month - 1, i + 1), "yyyy-MM-dd"))
      : []
    const serie = montarSerie(filtered.filter(r => r.created_at).map(r => ({ data: format(new Date(r.created_at), "yyyy-MM-dd"), hora: format(new Date(r.created_at), "HH:mm") })), modo, dias)
    const unidade = modo === "hora" ? "hora" : modo === "dia" ? "dia" : "mês"

    return { total, launched, pending, rate, examCounts, serie, unidade }
  }, [data, filter, periodoGlobal])

  const exames = [
    ["lab", "Laboratório"], ["rx", "Radiografia"], ["risco", "Risco cirúrgico"], ["tomografia", "Tomografia"],
    ["hemo", "Hemocomponentes"], ["opme", "OPME"], ["diabetes", "Diabetes"], ["hipertensao", "Hipertensão"],
  ].map(([id, nome]) => ({ nome, qtd: stats.examCounts[id] || 0 }))

  const situacao = [
    { nome: "Lançados", qtd: stats.launched, icon: ICONES.concluido },
    { nome: "Não lançados", qtd: stats.pending, icon: ICONES.pendente },
  ]

  if (loading) return <Carregando />
  if (erro) return (
    <div role="alert">
      <EstadoVazio icon={ICONES.alerta} titulo="Não foi possível carregar os indicadores" dica="Verifique a conexão e tente novamente.">
        <Button onClick={fetchData}><ICONES.atualizar aria-hidden /> Tentar de novo</Button>
      </EstadoVazio>
    </div>
  )

  const filtros = periodoGlobal ? undefined : (
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Visão" className="flex flex-wrap rounded-full bg-muted p-1">
          {['day', 'month', 'year'].map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={filter.period === p}
              onClick={() => setFilter(prev => ({ ...prev, period: p as any }))}
              className={cn("h-8 px-3 rounded-full text-sm transition-colors duration-150", FOCO, filter.period === p ? "bg-card text-foreground font-semibold shadow-xs" : "text-muted-foreground font-medium hover:text-foreground")}
            >
              {p === 'day' ? 'Diária' : p === 'month' ? 'Mensal' : 'Anual'}
            </button>
          ))}
        </div>

        {(filter.period === 'day') && (
          <label className={rotuloCampo}>
            Dia
            <select value={filter.day} onChange={e => setFilter(p => ({ ...p, day: parseInt(e.target.value) }))} className={campoSelect}>
              {Array.from({ length: 31 }, (_, i) => i + 1).map(d => <option key={d} value={d}>{d}</option>)}
            </select>
          </label>
        )}
        {(filter.period === 'day' || filter.period === 'month') && (
          <label className={rotuloCampo}>
            Mês
            <select value={filter.month} onChange={e => setFilter(p => ({ ...p, month: parseInt(e.target.value) }))} className={campoSelect}>
              {["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"].map((m, i) => (
                <option key={i} value={i + 1}>{m}</option>
              ))}
            </select>
          </label>
        )}
        <label className={rotuloCampo}>
          Ano
          <select value={filter.year} onChange={e => setFilter(p => ({ ...p, year: parseInt(e.target.value) }))} className={campoSelect}>
            {[2024, 2025, 2026].map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </label>
      </div>
  )

  return (
    <Grade className="items-stretch">
      <Bloco largura={8} className="flex flex-col">
        <Secao icon={ICONES.triagem} titulo="Resumo das triagens" acao={filtros}>
          <FaixaStatus
            rotulo="Indicadores de triagem"
            className="@2xl:grid-cols-4"
            itens={[
              { titulo: "Total de triagens", valor: stats.total, detalhe: "Volume captado", icon: ICONES.triagem },
              { titulo: "Lançados", valor: stats.launched, detalhe: "Já no sistema", icon: ICONES.concluido },
              { titulo: "Pendentes", valor: stats.pending, detalhe: "Aguardando lançamento", icon: ICONES.pendente },
              { titulo: "Eficiência", valor: `${stats.rate.toFixed(1)}%`, detalhe: "Taxa de lançamento", icon: TrendingUp },
            ]}
          />
        </Secao>
        <Secao className="flex-1 flex flex-col" icon={ICONES.grafico} titulo={`Triagens por ${stats.unidade}`}>
          <Evolucao serie={stats.serie} />
        </Secao>
      </Bloco>

      <Bloco largura={4} className="md:col-span-12 xl:col-span-4 flex flex-col">
        <Secao icon={ICONES.atividade} titulo="Situação do lançamento">
          {stats.total === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Sem dados no período.</p>
          ) : (
            <ul className="space-y-3">
              {situacao.map(({ nome, qtd, icon: Icon }) => (
                <li key={nome} className="rounded-2xl bg-muted p-3">
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="flex items-center gap-2 font-medium text-foreground"><Icon aria-hidden className="h-4 w-4 text-muted-foreground" />{nome}</span>
                    <span className="font-semibold tabular-nums text-foreground">{qtd.toLocaleString("pt-BR")} <span className="font-normal text-muted-foreground">({Math.round((qtd / stats.total) * 100)}%)</span></span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-card"><div className="h-full rounded-full bg-chart" style={{ width: `${(qtd / stats.total) * 100}%` }} /></div>
                </li>
              ))}
            </ul>
          )}
        </Secao>
        <Secao className="flex-1" icon={ICONES.ranking} titulo="Monitoramento de exames" detalhe="Itens marcados como Sim no checklist">
          <Ranking itens={exames.some(e => e.qtd > 0) ? [...exames].sort((a, b) => b.qtd - a.qtd) : []} />
        </Secao>
      </Bloco>
    </Grade>
  )
}
