"use client"

import { AlertTriangle, BarChart3 } from "lucide-react"
import { EstadoVazio } from "@/components/pagina"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

/** Legado: `tom` continua aceito pelos componentes, mas não colore mais nada. */
export const TONS = {
  teal: { icone: "bg-teal-50 text-teal-600 border-teal-100", barra: "bg-teal-500" },
  blue: { icone: "bg-blue-50 text-blue-600 border-blue-100", barra: "bg-blue-500" },
  emerald: { icone: "bg-emerald-50 text-emerald-600 border-emerald-100", barra: "bg-emerald-500" },
  rose: { icone: "bg-rose-50 text-rose-600 border-rose-100", barra: "bg-rose-500" },
  amber: { icone: "bg-amber-50 text-amber-600 border-amber-100", barra: "bg-amber-500" },
  indigo: { icone: "bg-indigo-50 text-indigo-600 border-indigo-100", barra: "bg-indigo-500" },
  slate: { icone: "bg-slate-100 text-slate-600 border-slate-200", barra: "bg-slate-500" },
} as const
export type Tom = keyof typeof TONS

export const FOCO = "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
const CARTAO = "bg-card rounded-3xl border border-border/60"

export function Kpi({ titulo, valor, detalhe, icon: Icon, pct, destaque, children, className }: { titulo: string; valor: string | number; detalhe?: string; icon: any; tom: Tom; pct?: number; destaque?: boolean; children?: React.ReactNode; className?: string }) {
  const zerado = valor === 0 || valor === "0.0%" || valor === "--"
  return (
    <div className={cn(CARTAO, "p-3 min-w-0 flex items-center gap-3", destaque && "bg-primary border-primary text-white", className)}>
      <span aria-hidden className={cn("h-10 w-10 shrink-0 grid place-items-center rounded-xl", destaque ? "bg-white text-primary" : "bg-brand-soft text-primary")}>
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex items-baseline gap-2">
          <span className={cn("text-xl font-semibold tabular-nums leading-tight", !destaque && zerado && "text-muted-foreground")}>{valor}</span>
          {pct !== undefined && !zerado && <span className={cn("text-xs tabular-nums", destaque ? "text-white/85" : "text-muted-foreground")}>{pct.toFixed(0)}%</span>}
        </p>
        <p className="truncate text-xs font-medium" title={detalhe}>{titulo}</p>
      </div>
      <div className="hidden 2xl:block">{children}</div>
    </div>
  )
}

/** Mini gráfico para o canto do Kpi. Só com série real já carregada; some se zerada. */
export function MiniBarras({ serie, clara }: { serie: { rotulo: string; qtd: number }[]; clara?: boolean }) {
  const max = Math.max(0, ...serie.map(s => s.qtd))
  if (max === 0) return null
  return (
    <div aria-hidden className="flex h-10 w-24 shrink-0 items-end gap-0.5">
      {serie.slice(-12).map((s, i) => (
        <span key={`${i}-${s.rotulo}`} title={`${s.rotulo}: ${s.qtd}`} className={cn("flex-1 rounded-sm", clara ? "bg-white/80" : "bg-chart/70")} style={{ height: `${Math.max(6, (s.qtd / max) * 100)}%` }} />
      ))}
    </div>
  )
}

export function Secao({ icon: Icon, titulo, detalhe, acao, children, className }: { icon: any; titulo: string; detalhe?: string; acao?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn(CARTAO, "p-5 min-w-0", className)}>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <span aria-hidden className="h-9 w-9 shrink-0 grid place-items-center rounded-xl bg-muted text-foreground"><Icon className="h-[18px] w-[18px]" /></span>
        <div className="flex-1 min-w-0">
          <h2 className="text-base font-semibold text-foreground leading-tight">{titulo}</h2>
          {detalhe && <p className="text-xs text-muted-foreground">{detalhe}</p>}
        </div>
        {acao}
      </div>
      {children}
    </section>
  )
}

/** Ranking horizontal (nome + barra + número). */
export function Ranking({ itens, vazio = "Sem dados no período." }: { itens: { nome: string; qtd: number }[]; tom?: Tom; vazio?: string }) {
  const max = Math.max(1, ...itens.map(i => i.qtd))
  if (itens.length === 0) return <p className="text-sm text-muted-foreground py-6 text-center">{vazio}</p>
  return (
    <ol className="space-y-3">
      {itens.map((i, idx) => (
        <li key={i.nome}>
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="font-medium text-foreground truncate"><span className="text-muted-foreground tabular-nums mr-2">{idx + 1}</span>{i.nome}</span>
            <span className="font-semibold text-foreground tabular-nums">{i.qtd.toLocaleString("pt-BR")}</span>
          </div>
          <div className="mt-1.5 h-2.5 rounded-full bg-muted overflow-hidden"><div className="h-full rounded-full bg-primary" style={{ width: `${(i.qtd / max) * 100}%` }} /></div>
        </li>
      ))}
    </ol>
  )
}

/** Barras verticais (evolução). */
export function Evolucao({ serie }: { serie: { rotulo: string; qtd: number }[]; tom?: Tom }) {
  const max = Math.max(0, ...serie.map(s => s.qtd))
  if (max === 0) return (
    <div className="min-h-56 flex-1 grid place-content-center justify-items-center gap-2 text-sm text-muted-foreground">
      <BarChart3 aria-hidden className="h-6 w-6" />Sem dados no período.
    </div>
  )
  const topo = max + (max % 2) // par, para o meio do eixo ser inteiro
  const n = serie.length
  const passo = n > 15 ? Math.max(2, Math.ceil(n / 16)) : 1
  const iMaior = serie.findIndex(s => s.qtd === max)
  return (
    <>
      <div aria-hidden className="flex min-h-56 flex-1 gap-2 pt-5 text-xs text-muted-foreground tabular-nums">
        <div className="relative w-8 shrink-0 mb-6 text-right">
          {[topo, topo / 2, 0].map((v, i) => <span key={i} className="absolute right-0 -translate-y-1/2" style={{ top: `${i * 50}%` }}>{v}</span>)}
        </div>
        <div className="flex-1 min-w-0 flex flex-col">
          <div className="relative flex-1">
            {[0, 50, 100].map(t => <div key={t} className="absolute inset-x-0 border-t" style={{ top: `${t}%` }} />)}
            <div className={cn("absolute inset-0 flex items-end", n > 31 ? "gap-px" : "gap-0.5 sm:gap-1.5")}>
              {serie.map((s, i) => (
                <div key={`${i}-${s.rotulo}`} className="flex-1 min-w-0 h-full flex flex-col justify-end items-center" title={`${s.rotulo}: ${s.qtd}`}>
                  <div className={cn("relative w-full max-w-14 rounded-xl", i === iMaior ? "bg-primary bg-[repeating-linear-gradient(135deg,transparent_0_6px,rgba(255,255,255,.22)_6px_9px)]" : "bg-brand-strong")} style={{ height: `${(s.qtd / topo) * 100}%` }}>
                    {(n <= 14 ? s.qtd > 0 : i === iMaior) && <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-0.5 font-medium text-foreground">{s.qtd}</span>}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className={cn("h-6 flex items-end", n > 31 ? "gap-px" : "gap-0.5 sm:gap-1.5")}>
            {serie.map((s, i) => (
              <div key={`${i}-${s.rotulo}`} className="flex-1 min-w-0 flex justify-center whitespace-nowrap">
                {i % passo === 0 ? s.rotulo : "\u00a0"}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="sr-only">
        <table>
          <caption>Valores do gráfico</caption>
          <thead><tr><th scope="col">Período</th><th scope="col">Quantidade</th></tr></thead>
          <tbody>{serie.map((s, i) => <tr key={`${i}-${s.rotulo}`}><th scope="row">{s.rotulo}</th><td>{s.qtd}</td></tr>)}</tbody>
        </table>
      </div>
    </>
  )
}

const BOTAO = cn("h-9 px-4 rounded-lg border border-input bg-card text-sm font-medium text-foreground hover:bg-muted transition-colors duration-150", FOCO)

export function Vazio({ dica, acao, onAcao }: { dica?: string; acao?: string; onAcao?: () => void }) {
  return (
    <EstadoVazio titulo="Nenhum registro no período" dica={dica}>
      {acao && onAcao ? <button type="button" onClick={onAcao} className={BOTAO}>{acao}</button> : null}
    </EstadoVazio>
  )
}

export function Erro({ onTentar }: { onTentar: () => void }) {
  return (
    <div role="alert" className={cn(CARTAO, "px-5 py-10 flex flex-col items-center gap-1 text-center")}>
      <AlertTriangle aria-hidden className="h-8 w-8 text-destructive" />
      <p className="mt-2 text-base font-semibold text-foreground">Não foi possível carregar</p>
      <button type="button" onClick={onTentar} className={cn(BOTAO, "mt-2")}>Tentar novamente</button>
    </div>
  )
}

export const GRADE_KPI = "grid grid-cols-2 md:grid-cols-3 2xl:grid-cols-6 gap-3"

export function Carregando() {
  return (
    <div className="space-y-4" role="status">
      <span className="sr-only">Carregando...</span>
      <div className={GRADE_KPI}>{[0, 1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-36 rounded-2xl" />)}</div>
      <Skeleton className="h-72 rounded-2xl" />
    </div>
  )
}

export const campoSelect = "h-9 max-w-[220px] min-w-0 bg-card border border-input rounded-lg text-sm text-foreground px-2.5 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
export const rotuloCampo = "flex items-center gap-2 min-w-0 text-sm font-medium text-secondary-foreground"

/** Série por hora, dia ou mês a partir de datas ISO. */
export function montarSerie(isos: { data: string; hora?: string }[], modo: "hora" | "dia" | "mes", dias: string[]) {
  const m: Record<string, number> = {}
  isos.forEach(r => {
    const k = modo === "hora" ? String(r.hora || "--").slice(0, 2) : modo === "dia" ? r.data.slice(0, 10) : r.data.slice(0, 7)
    m[k] = (m[k] || 0) + 1
  })
  if (modo === "dia") return dias.map(d => ({ rotulo: d.slice(8, 10), qtd: m[d] || 0 }))
  if (modo === "hora") return Object.keys(m).sort().map(k => ({ rotulo: `${k}h`, qtd: m[k] }))
  const meses = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"]
  return Object.keys(m).sort().map(k => ({ rotulo: meses[parseInt(k.slice(5, 7)) - 1] || k, qtd: m[k] }))
}
