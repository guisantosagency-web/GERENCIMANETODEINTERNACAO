import { Check, type LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"

export interface ItemFaixa {
  titulo: string
  valor: string | number
  detalhe?: string
  icon?: LucideIcon
  /** Com onClick o item vira filtro (botão) e o destaque sólido segue `ativo`. */
  onClick?: () => void
  ativo?: boolean
}

/** Faixa de status: números grandes lado a lado, um deles em destaque sólido. */
export function FaixaStatus({ itens, rotulo, className }: { itens: ItemFaixa[]; rotulo: string; className?: string }) {
  const filtro = itens.some(i => i.onClick)
  return (
    <div className="@container min-w-0">
      <div role="group" aria-label={rotulo} className={cn("grid grid-cols-2 gap-2", className)}>
        {itens.map((i, n) => {
          const solido = filtro ? !!i.ativo : n === 0
          const miolo = (
            <>
              {i.icon && <i.icon aria-hidden className={cn("h-10 w-10 shrink-0 rounded-xl p-2.5", solido ? "bg-white text-primary" : "bg-card text-primary")} />}
              <span className="min-w-0 flex-1">
                <span className="block text-xl font-semibold tabular-nums leading-tight">{i.valor}</span>
                <span className="block truncate text-xs font-medium" title={i.detalhe}>{i.titulo}</span>
              </span>
              {i.onClick && solido && <Check aria-hidden className="h-4 w-4 shrink-0" />}
            </>
          )
          const classe = cn("min-w-0 rounded-2xl p-3 flex items-center gap-3 text-left", solido ? "bg-primary text-primary-foreground" : "bg-muted text-foreground")
          return i.onClick ? (
            <button key={i.titulo} type="button" aria-pressed={!!i.ativo} onClick={i.onClick} className={cn(classe, "transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2", !solido && "hover:bg-brand-soft")}>
              {miolo}
            </button>
          ) : (
            <div key={i.titulo} className={classe}>{miolo}</div>
          )
        })}
      </div>
    </div>
  )
}
