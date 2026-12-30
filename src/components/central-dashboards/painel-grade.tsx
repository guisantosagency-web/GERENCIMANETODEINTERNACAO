"use client"

/** Faixa de indicadores: o principal em destaque e os demais ao lado, na mesma linha. */

/** Larguras de Bloco que só dividem a linha no xl, para não sobrar buraco em telas médias. */
export const TERCO = "md:col-span-12 xl:col-span-4"

export function KpisBento({ principal, children }: { principal: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-[1.5fr_repeat(5,1fr)] gap-4 [&>*:first-child]:max-xl:col-span-1">
      {principal}
      {children}
    </div>
  )
}
