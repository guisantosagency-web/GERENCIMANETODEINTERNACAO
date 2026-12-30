"use client"

/** Calendário grande do agendamento: mostra em cada dia as vagas livres do médico. Só apresentação. */
import { useState } from "react"
import { addDays, addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, isBefore, isSameDay, isSameMonth, startOfMonth, startOfToday, startOfWeek } from "date-fns"
import { ptBR } from "date-fns/locale"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { cn } from "@/lib/utils"

const FOCO = "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
const PILULA = cn("h-9 px-4 rounded-full text-sm font-medium bg-muted hover:bg-brand-soft transition-colors disabled:opacity-50", FOCO)

export type VagasDoDia = { max: number; available: number } | null

export function CalendarioVagas({ valor, onChange, vagas }: { valor: Date; onChange: (d: Date) => void; vagas: (d: Date) => VagasDoDia }) {
  const [mes, setMes] = useState(startOfMonth(valor))
  // Acompanha a data escolhida por fora (ex.: formulário limpo depois de agendar)
  const [visto, setVisto] = useState(valor)
  if (!isSameDay(visto, valor)) {
    setVisto(valor)
    setMes(startOfMonth(valor))
  }

  const hoje = startOfToday()
  const dias = eachDayOfInterval({ start: startOfWeek(mes), end: endOfWeek(endOfMonth(mes)) })
  const temMedico = vagas(hoje) !== null
  // Primeiro dia com vaga livre nos próximos 6 meses
  const proxima = temMedico
    ? Array.from({ length: 180 }, (_, i) => addDays(hoje, i)).find((d) => (vagas(d)?.available ?? 0) > 0)
    : undefined
  const escolher = (d: Date) => { onChange(d); setMes(startOfMonth(d)) }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" aria-label="Mês anterior" onClick={() => setMes(addMonths(mes, -1))} className={cn("h-10 w-10 grid place-items-center rounded-full bg-muted hover:bg-brand-soft", FOCO)}><ChevronLeft className="h-5 w-5" /></button>
        <p aria-live="polite" className="min-w-44 text-center text-lg font-semibold first-letter:uppercase">{format(mes, "MMMM yyyy", { locale: ptBR })}</p>
        <button type="button" aria-label="Próximo mês" onClick={() => setMes(addMonths(mes, 1))} className={cn("h-10 w-10 grid place-items-center rounded-full bg-muted hover:bg-brand-soft", FOCO)}><ChevronRight className="h-5 w-5" /></button>
        <div className="ml-auto flex flex-wrap gap-2">
          <button type="button" onClick={() => escolher(hoje)} className={PILULA}>Hoje</button>
          <button type="button" onClick={() => escolher(addDays(hoje, 1))} className={PILULA}>Amanhã</button>
          {temMedico && (
            <button type="button" disabled={!proxima} onClick={() => proxima && escolher(proxima)} className={cn(PILULA, "bg-brand-soft text-brand-strong font-semibold")}>
              {proxima ? `Próxima vaga · ${format(proxima, "dd/MM")}` : "Sem vagas abertas"}
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1.5">
        {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((d) => (
          <span key={d} aria-hidden className="pb-1 text-center text-xs font-medium text-muted-foreground">{d}</span>
        ))}
        {dias.map((d) => {
          const v = vagas(d)
          const sel = isSameDay(d, valor)
          const passado = isBefore(d, hoje)
          const livre = !passado && !!v && v.available > 0
          const lotado = !passado && !!v && v.max > 0 && v.available === 0
          const texto = livre ? `${v!.available} ${v!.available === 1 ? "vaga" : "vagas"}` : lotado ? "Lotado" : ""
          return (
            <button key={d.toISOString()} type="button" onClick={() => escolher(d)} aria-pressed={sel}
              aria-label={`${format(d, "d 'de' MMMM", { locale: ptBR })}${texto ? `, ${texto}` : ""}`}
              className={cn(
                "h-14 [@media(max-height:760px)]:h-11 min-w-0 rounded-xl border flex flex-col items-center justify-center gap-0.5 transition-colors", FOCO,
                sel ? "bg-primary border-primary text-primary-foreground shadow-md shadow-primary/30"
                  : livre ? "bg-brand-soft border-transparent hover:border-primary"
                  : "bg-card border-border hover:border-primary",
                !sel && (passado || !isSameMonth(d, mes)) && "opacity-40",
                !sel && isSameDay(d, hoje) && "border-primary",
              )}>
              <span className="text-base font-semibold tabular-nums leading-none">{format(d, "d")}</span>
              <span className={cn("h-4 text-[11px] leading-4 font-medium truncate max-w-full px-1", !sel && livre && "text-brand-strong", !sel && lotado && "text-destructive")}>{texto}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
