// Regras do módulo Consultório (contas consultorio01, consultorio02, ...).

// "consultorio01" -> "CONSULTÓRIO 01". Retorna null se o usuário não for conta de consultório.
export function consultorioDoUsuario(username?: string | null): string | null {
  if (!username) return null
  const m = username.trim().toLowerCase().match(/^consult[oó]rio\s*0*(\d+)$/)
  if (!m) return null
  return `CONSULTÓRIO ${m[1].padStart(2, "0")}`
}

export const SEM_PRIORIDADE = "Sem Prioridade"

export const OPCOES_PRIORIDADE = [
  { value: SEM_PRIORIDADE, label: "Normal" },
  { value: "Idoso (60+)", label: "Idoso 60+" },
  { value: "Gestante", label: "Gestante" },
  { value: "Prioritário", label: "Prioritário" },
]

export const TIPOS_CONSULTA = ["Primeira Consulta", "Retorno"] as const

export function ehPrioridade(priority?: string | null) {
  return !!priority && priority !== SEM_PRIORIDADE
}

type ItemFila = { priority?: string | null; arrival_time?: string | null }

// Ordem de chamada: alterna uma prioridade e um normal, cada grupo pela hora de chegada.
// "ultimaFoiPrioridade" diz quem foi chamado por último, para a alternância continuar
// de onde parou. Sem chamada anterior, começa pela prioridade.
export function ordenarFila<T extends ItemFila>(itens: T[], ultimaFoiPrioridade: boolean | null): T[] {
  const porChegada = (a: T, b: T) => (a.arrival_time || "").localeCompare(b.arrival_time || "")
  const prio = itens.filter(i => ehPrioridade(i.priority)).sort(porChegada)
  const normal = itens.filter(i => !ehPrioridade(i.priority)).sort(porChegada)

  const resultado: T[] = []
  let vezDaPrioridade = ultimaFoiPrioridade === null ? true : !ultimaFoiPrioridade
  while (prio.length || normal.length) {
    const fila = vezDaPrioridade ? prio : normal
    const outra = vezDaPrioridade ? normal : prio
    resultado.push((fila.length ? fila : outra).shift()!)
    vezDaPrioridade = !vezDaPrioridade
  }
  return resultado
}
