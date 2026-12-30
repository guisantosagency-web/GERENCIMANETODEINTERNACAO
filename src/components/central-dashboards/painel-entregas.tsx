"use client"

import { useEffect, useMemo, useState } from "react"
import { createBrowserClient } from "@supabase/ssr"
import { differenceInCalendarDays, parseISO } from "date-fns"
import { PackageCheck, Clock, CheckCircle2, AlertTriangle, Timer, FlaskConical, Users, Activity } from "lucide-react"
import { FaixaStatus, rolarPara, PILULA } from "./painel-internacoes"
import { cn } from "@/lib/utils"
import { lerTudo } from "@/lib/paginar"
import { ehPacienteTeste } from "@/lib/paciente-teste"
import { agrupamento, listarDias, type Periodo } from "@/lib/periodo"
import { Secao, Ranking, Evolucao, Carregando, Vazio, Erro, campoSelect, rotuloCampo, montarSerie } from "./ui"
import { Bloco, Grade, ICONES } from "@/components/pagina"

export function PainelEntregas({ periodo, onAmpliar }: { periodo: Periodo; onAmpliar?: () => void }) {
  const supabase = useMemo(() => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!), [])
  const [linhas, setLinhas] = useState<any[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(false)
  const [tentativa, setTentativa] = useState(0)
  const [procedimento, setProcedimento] = useState("")

  useEffect(() => {
    let vivo = true
    ;(async () => {
      setCarregando(true)
      setErro(false)
      let data: any[] = []
      try { data = await lerTudo(() => supabase.from("exam_appointments").select("*").neq("status", "cancelado").gte("exam_date", periodo.inicio).lte("exam_date", periodo.fim).order("id")) } catch (e) { console.error(e); if (vivo) setErro(true) }
      if (vivo) { setLinhas(data); setCarregando(false) }
    })()
    return () => { vivo = false }
  }, [periodo.inicio, periodo.fim, supabase, tentativa])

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
  if (erro) return <Erro onTentar={() => setTentativa(t => t + 1)} />
  return (
    <div className="space-y-4">

      <FaixaStatus rotulo="Resumo do período" grade="grid-cols-2 md:grid-cols-3 xl:grid-cols-6" itens={[
        { titulo: "Exames", valor: s.total, detalhe: "com resultado a entregar", icon: FlaskConical, onAbrir: rolarPara("lista-painel"), rotuloAcao: "Ver rankings" },
        { titulo: "Entregues", valor: s.entregues, detalhe: "resultado nas mãos", icon: CheckCircle2, pct: s.taxa },
        { titulo: "Aguardando", valor: s.pendentes, detalhe: "ainda não retirados", icon: Clock },
        { titulo: "Atrasados", valor: s.atrasados, detalhe: "15 dias ou mais", icon: AlertTriangle },
        { titulo: "Pacientes", valor: s.pacientes, detalhe: "pessoas diferentes", icon: Users },
        { titulo: "Tempo até a entrega", valor: s.medio === null ? "--" : `${s.medio} dias`, detalhe: "média do exame à entrega", icon: Timer },
      ]} />
      <Grade className="items-stretch">
        <Bloco largura={8} className="flex flex-col">
          <Secao className="flex-1 flex flex-col" icon={Activity} titulo={"Entregas realizadas"} detalhe={`${periodo.rotulo} · por data de entrega`} acao={
      <div role="group" aria-label="Filtros de Entregas" className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <label className={rotuloCampo}>Procedimento
          <select value={procedimento} onChange={e => setProcedimento(e.target.value)} className={cn(campoSelect, PILULA)}>
            <option value="">Todos</option>{procs.map(p => <option key={p} value={p}>{p}</option>)}
          </select></label>
        <p className="text-xs text-muted-foreground">exames feitos no período</p>
      </div>
          }>
            {lista.length === 0 ? (
        base.length === 0
          ? <Vazio dica="Escolha outro período para ver os indicadores." acao="Ver este ano" onAcao={onAmpliar} />
          : <Vazio dica="Os filtros escolhidos não têm registros." acao="Limpar filtros" onAcao={() => { setProcedimento("") }} />
            ) : (
              <Evolucao serie={serie} tom="emerald" />
            )}
          </Secao>
        </Bloco>
        <Bloco largura={4} className="md:col-span-12">
          <div id="lista-painel" className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-1 xl:content-start gap-4 scroll-mt-24">
            <Secao icon={PackageCheck} titulo="Quem entregou" detalhe="Top 8"><Ranking itens={s.porQuem} tom="emerald" /></Secao>
            <Secao icon={Clock} titulo="Aguardando entrega, por exame" detalhe="Top 8"><Ranking itens={s.pendPorProc} tom="amber" /></Secao>
          </div>
        </Bloco>
      </Grade>
    </div>
  )
}
