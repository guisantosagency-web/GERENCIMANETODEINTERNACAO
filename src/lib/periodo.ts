import { addDays, differenceInCalendarDays, endOfMonth, format, parseISO, startOfMonth, startOfYear, subMonths } from "date-fns"

/** Período global da central de dashboards. Datas em yyyy-MM-dd, ambas inclusivas. */
export type Periodo = { inicio: string; fim: string; rotulo: string }

const iso = (d: Date) => format(d, "yyyy-MM-dd")
const br = (s: string) => format(parseISO(s), "dd/MM/yyyy")

export type PresetPeriodo = "hoje" | "7d" | "30d" | "mes" | "mes_passado" | "ano" | "custom"

export const PRESETS: { id: PresetPeriodo; rotulo: string }[] = [
  { id: "hoje", rotulo: "Hoje" },
  { id: "7d", rotulo: "7 dias" },
  { id: "30d", rotulo: "30 dias" },
  { id: "mes", rotulo: "Este mês" },
  { id: "mes_passado", rotulo: "Mês passado" },
  { id: "ano", rotulo: "Este ano" },
]

export function periodoDoPreset(id: PresetPeriodo, custom?: { inicio: string; fim: string }): Periodo {
  const hoje = new Date()
  switch (id) {
    case "hoje": return { inicio: iso(hoje), fim: iso(hoje), rotulo: "Hoje" }
    case "7d": return { inicio: iso(addDays(hoje, -6)), fim: iso(hoje), rotulo: "Últimos 7 dias" }
    case "30d": return { inicio: iso(addDays(hoje, -29)), fim: iso(hoje), rotulo: "Últimos 30 dias" }
    case "mes_passado": { const m = subMonths(hoje, 1); return { inicio: iso(startOfMonth(m)), fim: iso(endOfMonth(m)), rotulo: "Mês passado" } }
    case "ano": return { inicio: iso(startOfYear(hoje)), fim: iso(hoje), rotulo: `Ano de ${hoje.getFullYear()}` }
    case "custom": {
      const i = custom?.inicio || iso(hoje), f = custom?.fim || iso(hoje)
      return { inicio: i <= f ? i : f, fim: i <= f ? f : i, rotulo: `${br(i <= f ? i : f)} a ${br(i <= f ? f : i)}` }
    }
    default: return { inicio: iso(startOfMonth(hoje)), fim: iso(endOfMonth(hoje)), rotulo: "Este mês" }
  }
}

export const nDias = (p: Periodo) => differenceInCalendarDays(parseISO(p.fim), parseISO(p.inicio)) + 1
export const listarDias = (p: Periodo) => Array.from({ length: nDias(p) }, (_, i) => iso(addDays(parseISO(p.inicio), i)))
export const dentroDoPeriodo = (dataIso: string | null | undefined, p: Periodo) => !!dataIso && dataIso.slice(0, 10) >= p.inicio && dataIso.slice(0, 10) <= p.fim

/** Aceita "dd/MM/yyyy", "dd.MM.yy", "yyyy-MM-dd" e timestamps; devolve yyyy-MM-dd ou "". */
export function paraIsoData(v?: string | null): string {
  if (!v) return ""
  const s = String(v).trim()
  const a = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (a) return `${a[1]}-${a[2]}-${a[3]}`
  const b = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/)
  if (b) {
    const ano = b[3].length === 2 ? `20${b[3]}` : b[3]
    return `${ano}-${b[2].padStart(2, "0")}-${b[1].padStart(2, "0")}`
  }
  return ""
}

/** Agrupamento do gráfico de evolução conforme o tamanho do período. */
export function agrupamento(p: Periodo): "hora" | "dia" | "mes" {
  const n = nDias(p)
  return n <= 1 ? "hora" : n <= 62 ? "dia" : "mes"
}
