"use client"

/** Peças da grade bento das telas de Exames. Só apresentação. */
import { ArrowRight, Search, X, type LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"

const FOCO = "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
export const CARTAO = "bg-card rounded-3xl border border-border/60 min-w-0"
/** Lista encaixada dentro de um `Cartao`: sem segunda moldura. */
export const LISTA_NO_CARTAO = "rounded-none border-0 border-t"
export const BOTAO_REDONDO = cn("h-10 w-10 shrink-0 grid place-items-center rounded-full bg-muted text-foreground hover:bg-accent transition-colors disabled:opacity-50", FOCO)

export type ItemFaixa = {
  rotulo: string
  valor: string | number
  detalhe?: string
  icon: LucideIcon
  onClick?: () => void
  ativo?: boolean
}

/** Faixa de status: o primeiro item é sólido; os clicáveis ganham botão redondo com seta. */
export function FaixaStatus({ titulo, itens, className }: { titulo: string; itens: ItemFaixa[]; className?: string }) {
  return (
    <section aria-label={titulo} className={cn(CARTAO, "p-2 @container", className)}>
      <div className="grid h-full grid-cols-2 gap-2 @2xl:flex">
        {itens.map((it, i) => {
          const solido = i === 0
          const miolo = (
            <>
              <it.icon aria-hidden className={cn("h-10 w-10 shrink-0 rounded-xl p-2.5", solido ? "bg-white text-primary" : "bg-card text-primary")} />
              <span className="min-w-0 flex-1">
                <span className="block text-xl font-semibold tabular-nums leading-tight">{it.valor}</span>
                <span className="block truncate text-xs font-medium" title={it.detalhe}>{it.rotulo}</span>
              </span>
              {it.onClick && <ArrowRight aria-hidden className="h-4 w-4 shrink-0 max-xl:hidden" />}
            </>
          )
          const classe = cn(
            "min-w-0 rounded-2xl p-3 text-left flex items-center gap-3 border",
            solido ? "col-span-2 @2xl:flex-[1.6] bg-primary border-primary text-white" : "@2xl:flex-1 bg-muted/60 border-transparent text-foreground",
            it.ativo && !solido && "border-primary bg-brand-soft",
            it.ativo && solido && "ring-2 ring-brand-strong",
          )
          return it.onClick
            ? <button key={it.rotulo} type="button" onClick={it.onClick} aria-pressed={!!it.ativo} className={cn(classe, FOCO)}>{miolo}</button>
            : <div key={it.rotulo} className={classe}>{miolo}</div>
        })}
      </div>
    </section>
  )
}

/** Cartão com título e controles (pílulas, busca, botões redondos) no próprio cabeçalho. */
export function Cartao({ icon: Icon, titulo, detalhe, acoes, filtros, children, className }: { icon: LucideIcon; titulo: string; detalhe?: React.ReactNode; acoes?: React.ReactNode; filtros?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn(CARTAO, "overflow-hidden", className)}>
      <div className="p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <span aria-hidden className="h-10 w-10 shrink-0 grid place-items-center rounded-full bg-muted"><Icon className="h-[18px] w-[18px]" /></span>
          <div className="flex-1 min-w-[140px]">
            <h2 className="text-base font-semibold leading-tight text-foreground">{titulo}</h2>
            {detalhe && <p className="text-xs text-muted-foreground">{detalhe}</p>}
          </div>
          {acoes}
        </div>
        {filtros && <div className="flex flex-wrap items-center gap-2">{filtros}</div>}
      </div>
      {children}
    </section>
  )
}

export function Pilula({ ativa, onClick, children, className }: { ativa: boolean; onClick: () => void; children: React.ReactNode; className?: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={ativa}
      className={cn("min-h-9 max-w-full px-4 py-1.5 rounded-full text-sm inline-flex items-center gap-2 text-left transition-colors", FOCO,
        ativa ? "bg-primary text-primary-foreground font-semibold" : "bg-muted text-secondary-foreground font-medium hover:bg-accent", className)}>
      {children}
    </button>
  )
}

export function BuscaPilula({ valor, onChange, rotulo, placeholder, className }: { valor: string; onChange: (v: string) => void; rotulo: string; placeholder: string; className?: string }) {
  return (
    <div className={cn("relative flex-1 min-w-[180px]", className)}>
      <Search aria-hidden className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
      <input aria-label={rotulo} value={valor} onChange={e => onChange(e.target.value)} placeholder={placeholder}
        className={cn("h-10 w-full rounded-full border border-input bg-card pl-10 pr-10 text-sm text-foreground", FOCO)} />
      {valor && <button type="button" onClick={() => onChange("")} aria-label="Limpar busca" className={cn("absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full text-muted-foreground hover:text-foreground", FOCO)}><X aria-hidden className="h-4 w-4" /></button>}
    </div>
  )
}
