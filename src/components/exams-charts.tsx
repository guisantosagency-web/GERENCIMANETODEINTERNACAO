"use client"

import { useMemo } from "react"
import { Activity, BarChart3, CalendarCheck, CheckCircle2, FileText, UserX } from "lucide-react"
import { Secao, Ranking, FOCO } from "@/components/central-dashboards/ui"
import { cn } from "@/lib/utils"

/** Barra dupla: presenças e faltas (os números vão escritos ao lado). */
function BarraPresenca({ nome, presentes, faltas, max }: { nome: string; presentes: number; faltas: number; max: number }) {
  return (
    <li>
      <div className="flex flex-wrap items-center justify-between gap-x-3 text-sm">
        <span className="min-w-0 truncate font-medium">{nome}</span>
        <span className="text-xs text-muted-foreground tabular-nums">{presentes} atendidos · {faltas} faltas</span>
      </div>
      <div aria-hidden className="mt-1.5 flex h-1.5 rounded-full bg-muted overflow-hidden">
        <div className="h-full bg-emerald-600" style={{ width: `${(presentes / max) * 100}%` }} />
        <div className="h-full bg-destructive" style={{ width: `${(faltas / max) * 100}%` }} />
      </div>
    </li>
  )
}

const SEM_DADOS = <p className="py-6 text-center text-sm text-muted-foreground">Sem dados no período.</p>

export function ExamsCharts({ records, slots, onFilterChange }: { records: any[], slots?: any[], onFilterChange?: (type: string, val: string | null) => void }) {
  const chartData = useMemo(() => {
    let totalPresentes = 0
    let totalFaltas = 0

    const examBreakdown: Record<string, { name: string, presentes: number, faltas: number }> = {}
    const monthlyBreakdown: Record<string, { month: string, presentes: number, faltas: number }> = {}

    records?.forEach(r => {
      const isPresent = r.status === 'presente'
      const isFalta = r.status === 'falta'

      if (isPresent) totalPresentes++
      if (isFalta) totalFaltas++

      if (!examBreakdown[r.procedure_name]) {
        examBreakdown[r.procedure_name] = { name: r.procedure_name, presentes: 0, faltas: 0 }
      }
      if (isPresent) examBreakdown[r.procedure_name].presentes++
      if (isFalta) examBreakdown[r.procedure_name].faltas++

      const month = r.exam_date?.substring(0, 7)
      if (month) {
        if (!monthlyBreakdown[month]) {
          monthlyBreakdown[month] = { month, presentes: 0, faltas: 0 }
        }
        if (isPresent) monthlyBreakdown[month].presentes++
        if (isFalta) monthlyBreakdown[month].faltas++
      }
    })

    const examData = Object.values(examBreakdown).sort((a, b) => (b.presentes + b.faltas) - (a.presentes + a.faltas))
    const monthlyData = Object.values(monthlyBreakdown).sort((a, b) => a.month.localeCompare(b.month))

    const occupancyData = slots ? Object.entries(
      slots.reduce((acc: any, s: any) => {
        if (!acc[s.procedure_name]) acc[s.procedure_name] = 0
        acc[s.procedure_name] += s.total_slots
        return acc
      }, {})
    ).map(([name, total]: [string, any]) => {
      const used = records.filter(r => r.procedure_name === name).length
      const rate = total > 0 ? (used / total) * 100 : 0
      return { name, total, used, rate: Math.min(rate, 100).toFixed(0) }
    }).sort((a: any, b: any) => b.used - a.used).slice(0, 5) : []

    return { totalPresentes, totalFaltas, examData, monthlyData, occupancyData }
  }, [records, slots])

  const maxExame = Math.max(1, ...chartData.examData.map(e => e.presentes + e.faltas))
  const maxMes = Math.max(1, ...chartData.monthlyData.map(m => m.presentes + m.faltas))
  const total = chartData.totalPresentes + chartData.totalFaltas

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <Secao icon={CalendarCheck} titulo="Presenças e faltas" detalhe={`${total} no total`}>
        <div className="grid grid-cols-2 gap-3">
          {[
            { r: "Presentes", n: chartData.totalPresentes, icone: CheckCircle2, cor: "text-emerald-700" },
            { r: "Faltas", n: chartData.totalFaltas, icone: UserX, cor: "text-destructive" },
          ].map(c => (
            <button key={c.r} type="button" onClick={() => onFilterChange?.('status', c.r.toLowerCase())}
              className={cn("rounded-lg border p-4 text-left hover:bg-muted transition-colors duration-150", FOCO)}>
              <span className={cn("flex items-center gap-2 text-sm font-medium", c.cor)}><c.icone aria-hidden className="h-4 w-4" />{c.r}</span>
              <span className="mt-2 block text-[32px] font-semibold tabular-nums leading-none">{c.n}</span>
            </button>
          ))}
        </div>
      </Secao>

      <Secao icon={FileText} titulo="Procedimentos mais pedidos" detalhe={`${chartData.examData.length} ${chartData.examData.length === 1 ? "tipo" : "tipos"}`}>
        {chartData.examData.length === 0 ? SEM_DADOS : (
          <ul className="space-y-3 max-h-64 overflow-y-auto">
            {chartData.examData.map(e => <BarraPresenca key={e.name} nome={e.name} presentes={e.presentes} faltas={e.faltas} max={maxExame} />)}
          </ul>
        )}
      </Secao>

      <Secao icon={Activity} titulo="Evolução mensal">
        {chartData.monthlyData.length === 0 ? SEM_DADOS : (
          <ul className="space-y-3">
            {chartData.monthlyData.map(m => <BarraPresenca key={m.month} nome={`${m.month.slice(5, 7)}/${m.month.slice(0, 4)}`} presentes={m.presentes} faltas={m.faltas} max={maxMes} />)}
          </ul>
        )}
      </Secao>

      <Secao icon={BarChart3} titulo="Ocupação das vagas">
        {chartData.occupancyData.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Nenhuma vaga configurada.</p>
        ) : (
          <>
            <Ranking itens={chartData.occupancyData.map((d: any) => ({ nome: d.name, qtd: d.used }))} />
            <ul className="mt-3 pt-3 border-t space-y-1 text-xs text-muted-foreground tabular-nums">
              {chartData.occupancyData.map((d: any) => <li key={d.name}>{d.name}: {d.used} de {d.total} vagas ({d.rate}%)</li>)}
            </ul>
          </>
        )}
      </Secao>
    </div>
  )
}
