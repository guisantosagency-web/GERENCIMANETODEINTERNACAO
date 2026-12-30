"use client"

import { useMemo, useState } from "react"
import { Baby, Home, Activity, MapPin } from "lucide-react"
import { useAuth } from "@/lib/auth-context"
import { cn } from "@/lib/utils"
import { ehPacienteTeste } from "@/lib/paciente-teste"
import { agrupamento, dentroDoPeriodo, listarDias, paraIsoData, type Periodo } from "@/lib/periodo"
import { Secao, Ranking, Evolucao, Vazio, FOCO, campoSelect, rotuloCampo, montarSerie } from "./ui"
import { Bloco, Grade, ICONES } from "@/components/pagina"

export function PainelInternacoes({ periodo, onAmpliar }: { periodo: Periodo; onAmpliar?: () => void }) {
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
    <div className="space-y-4">

      <FaixaStatus rotulo="Resumo do período" grade="grid-cols-2 md:grid-cols-3 xl:grid-cols-6" itens={[
        { titulo: "Internações", valor: lista.length, detalhe: "no período", icon: ICONES.internacoes, onAbrir: rolarPara("lista-painel"), rotuloAcao: "Ver rankings" },
        { titulo: "UTI", valor: s.uti, detalhe: "destino ou leito UTI", icon: ICONES.uti, pct: pct(s.uti) },
        { titulo: "Crianças", valor: s.criancas, detalhe: "0 a 13 anos", icon: Baby, pct: pct(s.criancas) },
        { titulo: "Casa", valor: s.casa, detalhe: "vieram direto", icon: Home, pct: pct(s.casa) },
        { titulo: "Dias com fluxo", valor: s.dias, detalhe: "no período", icon: Activity },
        { titulo: "Cidades", valor: s.nCidades, detalhe: "de origem", icon: MapPin },
      ]} />
      <Grade className="items-stretch">
        <Bloco largura={8} className="flex flex-col">
          <Secao className="flex-1 flex flex-col" icon={Activity} titulo={modo === "hora" ? "Internações por horário" : modo === "dia" ? "Internações por dia" : "Internações por mês"} detalhe={periodo.rotulo} acao={
      <div role="group" aria-label="Filtros de Internações" className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {([["Cidade", cidade, setCidade, opcoes.cidades], ["Destino", destino, setDestino, opcoes.destinos], ["Procedência", procedencia, setProcedencia, opcoes.procedencias]] as const).map(([r, v, set, ops]) => (
          <label key={r} className={rotuloCampo}>{r}
            <select value={v} onChange={e => set(e.target.value)} className={cn(campoSelect, PILULA)}>
              <option value="">Todas</option>{ops.map(o => <option key={o} value={o}>{o}</option>)}
            </select></label>
        ))}
        {(cidade || destino || procedencia) && <button type="button" onClick={() => { setCidade(""); setDestino(""); setProcedencia("") }} className={cn("h-9 px-4 rounded-full border border-input bg-card text-sm font-medium text-foreground hover:bg-muted", FOCO)}>Limpar</button>}
      </div>
          }>
            {lista.length === 0 ? (
        doPeriodo.length === 0
          ? <Vazio dica="Escolha outro período para ver os indicadores." acao="Ver este ano" onAcao={onAmpliar} />
          : <Vazio dica="Os filtros escolhidos não têm registros." acao="Limpar filtros" onAcao={() => { setCidade(""); setDestino(""); setProcedencia("") }} />
            ) : (
              <Evolucao serie={serie} tom="indigo" />
            )}
          </Secao>
        </Bloco>
        <Bloco largura={4} className="md:col-span-12">
          <div id="lista-painel" className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-1 xl:content-start gap-4 scroll-mt-24">
            <Secao icon={MapPin} titulo="Cidades de origem" detalhe="Top 8"><Ranking itens={s.cidades} tom="indigo" /></Secao>
            <Secao icon={Home} titulo="Procedência" detalhe="Top 8"><Ranking itens={s.procedencias} tom="blue" /></Secao>
          </div>
        </Bloco>
      </Grade>
    </div>
  )
}

export type ItemFaixa = { titulo: string; valor: string | number; detalhe?: string; icon: React.ElementType; pct?: number; onAbrir?: () => void; rotuloAcao?: string }

/** Faixa de status: o primeiro item em destaque sólido; quem tem ação ganha o botão redondo com seta. */
export function FaixaStatus({ rotulo, itens, grade = "grid-cols-2 sm:grid-cols-4", primeiro }: { rotulo: string; itens: ItemFaixa[]; grade?: string; primeiro?: string }) {
  return (
    <section aria-label={rotulo} className="rounded-3xl bg-card border border-border/60 p-3 min-w-0">
      <ul className={cn("grid gap-3", grade)}>
        {itens.map((i, n) => (
          <li key={i.titulo} className={cn("relative min-w-0 rounded-2xl p-4", n === 0 ? cn("bg-primary text-primary-foreground", primeiro) : "bg-muted/60 text-foreground")}>
            <div className="flex items-start justify-between gap-2">
              <p className="min-w-0 text-3xl sm:text-4xl font-semibold tabular-nums leading-none tracking-tight break-words">{i.valor}</p>
              {i.onAbrir && (
                <button type="button" onClick={i.onAbrir} aria-label={i.rotuloAcao} title={i.rotuloAcao} className={cn("h-9 w-9 shrink-0 grid place-items-center rounded-full", n === 0 ? "bg-white text-primary" : "bg-card text-foreground", FOCO)}>
                  <ICONES.avancar aria-hidden className="h-4 w-4" />
                </button>
              )}
            </div>
            <p className="mt-3 flex items-center gap-1.5 text-sm font-medium leading-snug">
              <i.icon aria-hidden className="h-4 w-4 shrink-0" />
              <span className="min-w-0">{i.titulo}</span>
              {i.pct !== undefined && i.pct > 0 && <span className={cn("ml-auto rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums", n === 0 ? "bg-white/20" : "bg-card")}>{i.pct.toFixed(0)}%</span>}
            </p>
            {i.detalhe && <p className={cn("text-xs", n === 0 ? "text-white/85" : "text-muted-foreground")}>{i.detalhe}</p>}
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Cartão de indicador deitado: ícone, rótulo, número grande e mini gráfico opcional. */
export function CartaoIndicador({ titulo, valor, detalhe, icon: Icon, children }: { titulo: string; valor: string | number; detalhe?: string; icon: React.ElementType; children?: React.ReactNode }) {
  return (
    <div className="rounded-3xl bg-card border border-border/60 p-5 min-w-0 flex items-center gap-4">
      <span aria-hidden className="h-12 w-12 shrink-0 grid place-items-center rounded-2xl bg-brand-soft text-primary"><Icon className="h-5 w-5" /></span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-muted-foreground leading-snug">{titulo}</p>
        <p className="text-3xl font-semibold tabular-nums tracking-tight text-foreground leading-tight break-words">{valor}</p>
        {detalhe && <p className="text-xs text-muted-foreground">{detalhe}</p>}
      </div>
      {children}
    </div>
  )
}

export const rolarPara = (id: string) => () => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" })
export const PILULA = "rounded-full bg-muted border-transparent"
