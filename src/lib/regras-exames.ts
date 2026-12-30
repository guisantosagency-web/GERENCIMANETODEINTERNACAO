/** Regras puras do agendamento de exames. */

type Pessoa = { patient_name?: string | null; cpf?: string | null; sus?: string | null }

const digitos = (v?: string | null) => (v || "").replace(/\D/g, "")
const nome = (v?: string | null) => (v || "").trim().toUpperCase()

/** Identifica a pessoa na agenda: homônimos com documentos diferentes não se misturam. */
export const chavePessoa = (a: Pessoa) => `${nome(a.patient_name)}|${digitos(a.sus) || digitos(a.cpf)}`

/** CPF ou SUS iguais; ou mesmo nome sem nenhum documento que contradiga. */
export function mesmoPaciente(a: Pessoa, b: Pessoa) {
  const [cpfA, cpfB, susA, susB] = [digitos(a.cpf), digitos(b.cpf), digitos(a.sus), digitos(b.sus)]
  if (cpfA && cpfA === cpfB) return true
  if (susA && susA === susB) return true
  if (nome(a.patient_name) !== nome(b.patient_name)) return false
  return !(cpfA && cpfB) && !(susA && susB)
}

/** Horário sugerido ao escolher procedimento ou data. Ultrassom: terça 10h, quinta 7h, sexta 14h. */
export function horarioPadrao(procedimento: string, data: string) {
  if (!/ULTRASSONOGRAFIA|ULTRASSOM|USG/i.test(procedimento || "") || !data) return "07:00"
  const dia = new Date(data + "T00:00:00").getDay()
  return dia === 2 ? "10:00" : dia === 5 ? "14:00" : "07:00"
}
