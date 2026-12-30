"use client"

import { useEffect, useMemo, useState } from "react"
import { createBrowserClient } from "@supabase/ssr"
import { differenceInMinutes } from "date-fns"
import { CalendarCheck, CheckCircle2, UserX, BarChart3, Timer, Stethoscope, Users, Activity } from "lucide-react"
import { FaixaStatus, rolarPara, PILULA } from "./painel-internacoes"
import { useAuth } from "@/lib/auth-context"
import { cn } from "@/lib/utils"
import { lerTudo } from "@/lib/paginar"
import { ehPacienteTeste } from "@/lib/paciente-teste"
import { doModulo, type ModuloConsulta } from "@/lib/modulo-consulta"
import { ehPrioridade } from "@/lib/consultorio"
import { agrupamento, listarDias, type Periodo } from "@/lib/periodo"
import { Secao, Ranking, Evolucao, Carregando, Vazio, Erro, campoSelect, rotuloCampo, montarSerie } from "./ui"
import { Bloco, Grade, ICONES } from "@/components/pagina"

export function PainelConsultas({ periodo, modulo, onAmpliar }: { periodo: Periodo; modulo: ModuloConsulta; onAmpliar?: () => void }) {
  const { doctors } = useAuth()
  const supabase = useMemo(() => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!), [])
  const [linhas, setLinhas] = useState<any[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(false)
  const [tentativa, setTentativa] = useState(0)
  const [medico, setMedico] = useState("")
  const [prioridade, setPrioridade] = useState<"" | "sim" | "nao">("")

  useEffect(() => {
    let vivo = true
    ;(async () => {
      setCarregando(true)
      setErro(false)
      let data: any[] = []
      try { data = await lerTudo(() => supabase.from("consultations").select("*").gte("date", periodo.inicio).lte("date", periodo.fim).order("id")) } catch (e) { console.error(e); if (vivo) setErro(true) }
      if (vivo) { setLinhas(data); setCarregando(false) }
    })()
    return () => { vivo = false }
  }, [periodo.inicio, periodo.fim, supabase, tentativa])

  const nomeMedico = (id: any) => doctors.find((d: any) => String(d.id) === String(id))?.name || "Sem médico"
  const base = useMemo(() => linhas.filter(c => doModulo(c, modulo) && !ehPacienteTeste(c.patient_name, c.cpf)), [linhas, modulo])
  const medicos = useMemo(() => Array.from(new Set(base.map(c => String(c.doctor_id)))).map(id => ({ id, nome: nomeMedico(id) })).sort((a, b) => a.nome.localeCompare(b.nome)), [base, doctors])
  const lista = useMemo(() => base.filter(c => (!medico || String(c.doctor_id) === medico) && (!prioridade || (prioridade === "sim") === ehPrioridade(c.priority))), [base, medico, prioridade])

  const s = useMemo(() => {
    const atendidos = lista.filter(c => c.status === "Atendido" || c.status === "Finalizado").length
    const faltas = lista.filter(c => c.status === "Falta").length
    const decididos = atendidos + faltas
    const esperas = lista.map(c => (c.arrival_time && c.called_at ? differenceInMinutes(new Date(c.called_at), new Date(c.arrival_time)) : null)).filter((n): n is number => n !== null && n >= 0 && n < 600)
    const porMedico: Record<string, number> = {}, porRecep: Record<string, number> = {}
    lista.forEach(c => {
      const m = nomeMedico(c.doctor_id); porMedico[m] = (porMedico[m] || 0) + 1
      const r = (c.receptionist_name || "Sistema").toString().toUpperCase(); porRecep[r] = (porRecep[r] || 0) + 1
    })
    const top = (m: Record<string, number>) => Object.entries(m).map(([nome, qtd]) => ({ nome, qtd })).sort((a, b) => b.qtd - a.qtd).slice(0, 8)
    return {
      total: lista.length, atendidos, faltas,
      abs: decididos ? (faltas / decididos) * 100 : 0,
      prioritarios: lista.filter(c => ehPrioridade(c.priority)).length,
      espera: esperas.length ? Math.round(esperas.reduce((a, b) => a + b, 0) / esperas.length) : null,
      medicos: top(porMedico), recep: top(porRecep),
      pacientes: new Set(lista.map(c => c.cpf || c.patient_name)).size,
    }
  }, [lista, doctors])

  const modo = agrupamento(periodo)
  const serie = useMemo(() => montarSerie(lista.map(c => ({ data: c.date, hora: String(c.time || "--") })), modo, listarDias(periodo)), [lista, modo, periodo])
  const rotulo = modulo === "Retorno" ? "Retornos" : "Consultas"

  if (carregando) return <Carregando />
  if (erro) return <Erro onTentar={() => setTentativa(t => t + 1)} />
  return (
    <div className="space-y-4">

      <FaixaStatus rotulo="Resumo do período" grade="grid-cols-2 md:grid-cols-3 xl:grid-cols-6" itens={[
        { titulo: rotulo, valor: s.total, detalhe: "agendadas no período", icon: CalendarCheck, onAbrir: rolarPara("lista-painel"), rotuloAcao: "Ver rankings" },
        { titulo: "Atendidos", valor: s.atendidos, detalhe: "saíram atendidos", icon: CheckCircle2 },
        { titulo: "Faltas", valor: s.faltas, detalhe: "não compareceram", icon: UserX },
        { titulo: "Absenteísmo", valor: `${s.abs.toFixed(1)}%`, detalhe: "faltas entre os decididos", icon: BarChart3 },
        { titulo: "Pacientes", valor: s.pacientes, detalhe: "pessoas diferentes", icon: Users },
        { titulo: "Espera média", valor: s.espera === null ? "--" : `${s.espera} min`, detalhe: "chegada até a chamada", icon: Timer },
      ]} />
      <Grade className="items-stretch">
        <Bloco largura={8} className="flex flex-col">
          <Secao className="flex-1 flex flex-col" icon={Activity} titulo={modo === "hora" ? `${rotulo} por horário` : modo === "dia" ? `${rotulo} por dia` : `${rotulo} por mês`} detalhe={`${periodo.rotulo} · ${s.prioritarios} prioritários`} acao={
      <div role="group" aria-label={`Filtros de ${rotulo}`} className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <label className={rotuloCampo}>Médico
          <select value={medico} onChange={e => setMedico(e.target.value)} className={cn(campoSelect, PILULA)}>
            <option value="">Todos</option>{medicos.map(m => <option key={m.id} value={m.id}>{m.nome}</option>)}
          </select></label>
        <label className={rotuloCampo}>Prioridade
          <select value={prioridade} onChange={e => setPrioridade(e.target.value as any)} className={cn(campoSelect, PILULA)}>
            <option value="">Todas</option><option value="sim">Só prioritários</option><option value="nao">Só normais</option>
          </select></label>
      </div>
          }>
            {lista.length === 0 ? (
        base.length === 0
          ? <Vazio dica="Escolha outro período para ver os indicadores." acao="Ver este ano" onAcao={onAmpliar} />
          : <Vazio dica="Os filtros escolhidos não têm registros." acao="Limpar filtros" onAcao={() => { setMedico(""); setPrioridade("") }} />
            ) : (
              <Evolucao serie={serie} tom="indigo" />
            )}
          </Secao>
        </Bloco>
        <Bloco largura={4} className="md:col-span-12">
          <div id="lista-painel" className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-1 xl:content-start gap-4 scroll-mt-24">
            <Secao icon={Stethoscope} titulo="Por médico" detalhe="Top 8"><Ranking itens={s.medicos} tom="indigo" /></Secao>
            <Secao icon={ICONES.recepcionista} titulo="Por recepcionista" detalhe="Quem agendou · Top 8"><Ranking itens={s.recep} tom="amber" /></Secao>
          </div>
        </Bloco>
      </Grade>
    </div>
  )
}
