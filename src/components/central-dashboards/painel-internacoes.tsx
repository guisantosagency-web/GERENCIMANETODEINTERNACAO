"use client"

import { useMemo, useState } from "react"
import { Users, Bed, Baby, Home, Activity, MapPin } from "lucide-react"
import { useAuth } from "@/lib/auth-context"
import { ehPacienteTeste } from "@/lib/paciente-teste"
import { agrupamento, dentroDoPeriodo, listarDias, paraIsoData, type Periodo } from "@/lib/periodo"
import { Kpi, Secao, Ranking, Evolucao, campoSelect, montarSerie } from "./ui"

export function PainelInternacoes({ periodo }: { periodo: Periodo }) {
  const { patients } = useAuth()
  const [cidade, setCidade] = useState("")
  const [destino, setDestino] = useState("")
  const [procedencia, setProcedencia] = useState("")

  const doPeriodo = useMemo(
    () => patients.filter(p => !ehPacienteTeste(p.paciente, p.cpf) && dentroDoPeriodo(paraIsoData(p.data), periodo)),
    [patients, periodo],
  )
  const opcoes = useMemo(() => {
    const u = (f: (p: any) => string | undefined) => Array.from(new Set(doPeriodo.map(f).filter(Boolean) as string[])).sort()
    return { cidades: u(p => p.cidadeOrigem), destinos: u(p => p.destino), procedencias: u(p => p.procedencia) }
  }, [doPeriodo])

  const lista = useMemo(
    () => doPeriodo.filter(p => (!cidade || p.cidadeOrigem === cidade) && (!destino || p.destino === destino) && (!procedencia || p.procedencia === procedencia)),
    [doPeriodo, cidade, destino, procedencia],
  )

  const s = useMemo(() => {
    let uti = 0, criancas = 0, casa = 0
    const cid: Record<string, number> = {}, proc: Record<string, number> = {}, dias = new Set<string>()
    lista.forEach(p => {
      const c = (p.cidadeOrigem || "NÃO INFORMADO").trim().toUpperCase(); cid[c] = (cid[c] || 0) + 1
      const pr = (p.procedencia || "NÃO INFORMADO").trim().toUpperCase(); proc[pr] = (proc[pr] || 0) + 1
      dias.add(paraIsoData(p.data))
      if ((p.leito || "").toUpperCase().includes("UTI") || (p.destino || "").toUpperCase().includes("UTI")) uti++
      const idade = parseInt(String(p.idade).replace(/\D/g, "")) || 0
      if (idade >= 0 && idade <= 13) criancas++
      if (p.isResidencia === true || pr.includes("RESID") || pr === "CASA" || pr === "DOMICILIO") casa++
    })
    const top = (m: Record<string, number>, n = 8) => Object.entries(m).map(([nome, qtd]) => ({ nome, qtd })).sort((a, b) => b.qtd - a.qtd).slice(0, n)
    return { uti, criancas, casa, dias: dias.size, nCidades: Object.keys(cid).length, cidades: top(cid), procedencias: top(proc) }
  }, [lista])

  const modo = agrupamento(periodo)
  const serie = useMemo(
    () => montarSerie(lista.map(p => ({ data: paraIsoData(p.data), hora: p.horario })), modo, listarDias(periodo)),
    [lista, modo, periodo],
  )
  const pct = (n: number) => (lista.length ? (n / lista.length) * 100 : 0)

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm flex flex-wrap items-end gap-3">
        <p className="text-sm font-bold text-slate-700 mr-auto">Filtros de Internações</p>
        {([["Cidade", cidade, setCidade, opcoes.cidades], ["Destino", destino, setDestino, opcoes.destinos], ["Procedência", procedencia, setProcedencia, opcoes.procedencias]] as const).map(([r, v, set, ops]) => (
          <label key={r} className="flex flex-col gap-1"><span className="text-[11px] font-semibold text-slate-500 ml-0.5">{r}</span>
            <select value={v} onChange={e => set(e.target.value)} className={campoSelect}>
              <option value="">Todas</option>{ops.map(o => <option key={o} value={o}>{o}</option>)}
            </select></label>
        ))}
        {(cidade || destino || procedencia) && <button onClick={() => { setCidade(""); setDestino(""); setProcedencia("") }} className="h-10 px-3.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-600 hover:bg-slate-50">Limpar</button>}
      </div>

      <div className="grid grid-cols-2 xl:grid-cols-6 gap-4">
        <Kpi titulo="Internações" valor={lista.length} detalhe="no período" icon={Users} tom="indigo" />
        <Kpi titulo="UTI" valor={s.uti} detalhe="destino ou leito UTI" icon={Bed} tom="rose" pct={pct(s.uti)} />
        <Kpi titulo="Crianças" valor={s.criancas} detalhe="0 a 13 anos" icon={Baby} tom="amber" pct={pct(s.criancas)} />
        <Kpi titulo="Casa" valor={s.casa} detalhe="vieram direto" icon={Home} tom="emerald" pct={pct(s.casa)} />
        <Kpi titulo="Dias com fluxo" valor={s.dias} icon={Activity} tom="blue" />
        <Kpi titulo="Cidades" valor={s.nCidades} detalhe="de origem" icon={MapPin} tom="slate" />
      </div>

      <Secao icon={Activity} titulo={modo === "hora" ? "Internações por horário" : modo === "dia" ? "Internações por dia" : "Internações por mês"} detalhe={periodo.rotulo}>
        <Evolucao serie={serie} tom="indigo" />
      </Secao>
      <div className="grid xl:grid-cols-2 gap-6">
        <Secao icon={MapPin} titulo="Cidades de origem" detalhe="Top 8"><Ranking itens={s.cidades} tom="indigo" /></Secao>
        <Secao icon={Home} titulo="Procedência" detalhe="Top 8"><Ranking itens={s.procedencias} tom="blue" /></Secao>
      </div>
    </div>
  )
}
