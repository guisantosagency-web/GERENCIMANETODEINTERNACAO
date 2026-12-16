"use client"

import { cn } from "@/lib/utils"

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

export function Kpi({ titulo, valor, detalhe, icon: Icon, tom, pct }: { titulo: string; valor: string | number; detalhe?: string; icon: any; tom: Tom; pct?: number }) {
  const t = TONS[tom]
  return (
    <div className="bg-white rounded-3xl p-5 border border-slate-200/70 shadow-sm">
      <div className="flex items-center justify-between">
        <span className={cn("h-10 w-10 rounded-xl border grid place-items-center", t.icone)}><Icon className="h-5 w-5" /></span>
        {pct !== undefined && <span className="text-xs font-bold text-slate-400 tabular-nums">{pct.toFixed(0)}%</span>}
      </div>
      <p className="mt-4 text-3xl font-bold text-slate-800 tabular-nums leading-none">{valor}</p>
      <p className="mt-1.5 text-sm font-semibold text-slate-600">{titulo}</p>
      {detalhe && <p className="text-xs text-slate-400">{detalhe}</p>}
      {pct !== undefined && <div className="mt-3 h-1.5 rounded-full bg-slate-100 overflow-hidden"><div className={cn("h-full rounded-full transition-all duration-700", t.barra)} style={{ width: `${Math.min(100, pct)}%` }} /></div>}
    </div>
  )
}

export function Secao({ icon: Icon, titulo, detalhe, children, className }: { icon: any; titulo: string; detalhe?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("bg-white rounded-3xl p-6 border border-slate-200/70 shadow-sm", className)}>
      <div className="flex items-center gap-3 mb-5">
        <span className="h-10 w-10 rounded-xl bg-slate-50 text-slate-500 border border-slate-200 grid place-items-center"><Icon className="h-5 w-5" /></span>
        <div>
          <h3 className="text-base font-bold text-slate-800 leading-tight">{titulo}</h3>
          {detalhe && <p className="text-xs text-slate-400 font-medium">{detalhe}</p>}
        </div>
      </div>
      {children}
    </section>
  )
}

/** Ranking horizontal (nome + barra + número). */
export function Ranking({ itens, tom = "teal", vazio = "Sem dados no período." }: { itens: { nome: string; qtd: number }[]; tom?: Tom; vazio?: string }) {
  const max = Math.max(1, ...itens.map(i => i.qtd))
  if (itens.length === 0) return <p className="text-sm text-slate-400 py-6 text-center">{vazio}</p>
  return (
    <ol className="space-y-3">
      {itens.map((i, idx) => (
        <li key={i.nome}>
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="font-semibold text-slate-700 truncate"><span className="text-slate-300 tabular-nums mr-2">{idx + 1}</span>{i.nome}</span>
            <span className="font-bold text-slate-800 tabular-nums">{i.qtd.toLocaleString("pt-BR")}</span>
          </div>
          <div className="mt-1.5 h-2 rounded-full bg-slate-100 overflow-hidden"><div className={cn("h-full rounded-full", TONS[tom].barra)} style={{ width: `${(i.qtd / max) * 100}%` }} /></div>
        </li>
      ))}
    </ol>
  )
}

/** Barras verticais (evolução). */
export function Evolucao({ serie, tom = "teal" }: { serie: { rotulo: string; qtd: number }[]; tom?: Tom }) {
  const max = Math.max(1, ...serie.map(s => s.qtd))
  if (serie.length === 0) return <p className="text-sm text-slate-400 py-6 text-center">Sem dados no período.</p>
  return (
    <div className="flex items-end gap-1.5 h-48 overflow-x-auto pb-1">
      {serie.map(s => (
        <div key={s.rotulo} className="flex-1 min-w-[18px] h-full flex flex-col justify-end items-center gap-1 group">
          <span className="text-[10px] font-bold text-slate-500 tabular-nums opacity-0 group-hover:opacity-100">{s.qtd}</span>
          <div className={cn("w-full rounded-t-md min-h-[3px]", s.qtd ? TONS[tom].barra : "bg-slate-100")} style={{ height: `${(s.qtd / max) * 85}%` }} title={`${s.rotulo}: ${s.qtd}`} />
          <span className="text-[10px] font-semibold text-slate-400 tabular-nums">{s.rotulo}</span>
        </div>
      ))}
    </div>
  )
}

export function Carregando() {
  return <div className="h-72 grid place-items-center"><div className="h-8 w-8 rounded-full border-4 border-slate-200 border-t-teal-500 animate-spin" /></div>
}

export const campoSelect = "h-10 bg-white border border-slate-300 rounded-xl text-sm font-semibold text-slate-700 px-3 cursor-pointer outline-none focus:border-teal-500 focus:ring-4 focus:ring-teal-500/15"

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
