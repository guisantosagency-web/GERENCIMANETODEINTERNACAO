"use client"

import { Check } from "lucide-react"
import { FOCO } from "@/components/central-dashboards/ui"
import { cn } from "@/lib/utils"

/** Segmentado Sim/Não: o estado é indicado por ícone e peso, não só por cor. */
export function SimNao({ sim, onChange, rotulo }: { sim: boolean; onChange: (v: boolean) => void; rotulo: string }) {
  return (
    <div role="group" aria-label={rotulo} className="inline-flex shrink-0 rounded-lg bg-muted p-1">
      {[true, false].map(v => (
        <button
          key={String(v)}
          type="button"
          aria-pressed={sim === v}
          onClick={() => onChange(v)}
          className={cn("h-8 min-w-16 px-3 rounded-md text-sm inline-flex items-center justify-center gap-1.5 transition-colors duration-150", FOCO, sim === v ? "bg-card text-foreground font-semibold shadow-xs" : "text-muted-foreground font-medium hover:text-foreground")}
        >
          {sim === v && <Check aria-hidden className="h-4 w-4" />}{v ? "Sim" : "Não"}
        </button>
      ))}
    </div>
  )
}
