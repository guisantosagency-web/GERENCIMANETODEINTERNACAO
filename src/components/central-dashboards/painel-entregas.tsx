"use client"

import { useEffect, useMemo, useState } from "react"
import { createBrowserClient } from "@supabase/ssr"
import { differenceInCalendarDays, parseISO } from "date-fns"
import { PackageCheck, Clock, CheckCircle2, AlertTriangle, Timer, FlaskConical, Users, Activity } from "lucide-react"
import { lerTudo } from "@/lib/paginar"
import { ehPacienteTeste } from "@/lib/paciente-teste"
import { agrupamento, listarDias, type Periodo } from "@/lib/periodo"
import { Kpi, Secao, Ranking, Evolucao, Carregando, campoSelect, montarSerie } from "./ui"

export function PainelEntregas({ periodo }: { periodo: Periodo }) {
  const supabase = useMemo(() => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!), [])
  const [linhas, setLinhas] = useState<any[]>([])
  const [carregando, setCarregando] = useState(true)
  const [procedimento, setProcedimento] = useState("")

  useEffect(() => {
    let vivo = true
    ;(async () => {
      setCarregando(true)
      let data: any[] = []
      try { data = await lerTudo(() => supabase.from("exam_appointments").select("*").neq("status", "cancelado").gte("exam_date", periodo.inicio).lte("exam_date", periodo.fim).order("id")) } catch (e) { console.error(e) }
      if (vivo) { setLinhas(data); setCarregando(false) }
    })()
    return () => { vivo = false }
  }, [periodo.inicio, periodo.fim, supabase])

  const base = useMemo(() => linhas.filter(a => !ehPacienteTeste(a.patient_name, a.cpf)), [linhas])
  const procs = useMemo(() => Array.from(new Set(base.map(a => (a.procedure_name || "NÃO INFORMADO").toUpperCase()))).sort(), [base])
  const lista = useMemo(() => base.filter(a => !procedimento || (a.procedure_name || "NÃO INFORMADO").toUpperCase() === procedimento), [base, procedimento])

  const s = useMemo(() => {
    const hoje = new Date()
    const entregues = lista.filter(a => a.result_delivered)
    const pendentes = lista.filter(a => !a.result_delivered)
    const tempos = entregues.map(a => (a.result_delivered_at && a.exam_date ? differenceInCalendarDays(new Date(a.result_delivered_at), parseISO(a.exam_date)) : null)).filter((n): n is number => n !== null && n >= 0)
    const atrasados = pendentes.filter(a => a.exam_date && differenceInCalendarDays(hoje, parseISO(a.exam_date)) >= 15).length
    const por: Record<string, number> = {}, pend: Record<string, number> = {}
    entregues.forEach(a => { const n = !a.result_delivered_by || a.result_delivered_by === "LOGADO" ? "Não registrado" : String(a.result_delivered_by).toUpperCase(); por[n] = (por[n] || 0) + 1 })
    pendentes.forEach(a => { const n = (a.procedure_name || "NÃO INFORMADO").toUpperCase(); pend[n] = (pend[n] || 0) + 1 })
    const top = (m: Record<string, number>) => Object.entries(m).map(([nome, qtd]) => ({ nome, qtd })).sort((a, b) => b.qtd - a.qtd).slice(0, 8)
    return {
      total: lista.length, entregues: entregues.length, pendentes: pendentes.length, atrasados,
      taxa: lista.length ? (entregues.length / lista.length) * 100 : 0,
      medio: tempos.length ? Math.round(tempos.reduce((a, b) => a + b, 0) / tempos.length) : null,
      porQuem: top(por), pendPorProc: top(pend), pacientes: new Set(lista.map(a => a.cpf || a.patient_name)).size,
    }
  }, [lista])

  const modo = agrupamento(periodo)
  const serie = useMemo(() => montarSerie(lista.filter(a => a.result_delivered && a.result_delivered_at).map(a => ({ data: String(a.result_delivered_at).slice(0, 10) })), modo === "hora" ? "dia" : modo, listarDias(periodo)), [lista, modo, periodo])

  if (carregando) return <Carregando />
  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm flex flex-wrap items-end gap-3">
        <p className="text-sm font-bold text-slate-700 mr-auto">Filtros de Entregas · exames feitos no período</p>
        <label className="flex flex-col gap-1"><span className="text-[11px] font-semibold text-slate-500 ml-0.5">Procedimento</span>
          <select value={procedimento} onChange={e => setProcedimento(e.target.value)} className={campoSelect}>
            <option value="">Todos</option>{procs.map(p => <option key={p} value={p}>{p}</option>)}
          </select></label>
      </div>

      <div className="grid grid-cols-2 xl:grid-cols-6 gap-4">
        <Kpi titulo="Exames" valor={s.total} detalhe="com resultado a entregar" icon={FlaskConical} tom="indigo" />
        <Kpi titulo="Pacientes" valor={s.pacientes} detalhe="pessoas diferentes" icon={Users} tom="blue" />
        <Kpi titulo="Entregues" valor={s.entregues} detalhe="resultado nas mãos" icon={CheckCircle2} tom="emerald" pct={s.taxa} />
        <Kpi titulo="Aguardando" valor={s.pendentes} detalhe="ainda não retirados" icon={Clock} tom="amber" />
        <Kpi titulo="Atrasados" valor={s.atrasados} detalhe="15 dias ou mais" icon={AlertTriangle} tom="rose" />
        <Kpi titulo="Tempo até a entrega" valor={s.medio === null ? "--" : `${s.medio} dias`} detalhe="média do exame à entrega" icon={Timer} tom="slate" />
      </div>

      <Secao icon={Activity} titulo="Entregas realizadas" detalhe={`${periodo.rotulo} · por data de entrega`}>
        <Evolucao serie={serie} tom="emerald" />
      </Secao>
      <div className="grid xl:grid-cols-2 gap-6">
        <Secao icon={PackageCheck} titulo="Quem entregou" detalhe="Top 8"><Ranking itens={s.porQuem} tom="emerald" /></Secao>
        <Secao icon={Clock} titulo="Aguardando entrega, por exame" detalhe="Top 8"><Ranking itens={s.pendPorProc} tom="amber" /></Secao>
      </div>
    </div>
  )
}
