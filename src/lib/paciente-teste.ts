/**
 * Paciente de teste da plataforma: serve para testar qualquer módulo e NUNCA conta como produção.
 * Os registros dele continuam aparecendo nas listas, filas e no histórico; só ficam fora de
 * dashboards, rankings, indicadores e cartões de resumo.
 *
 * Identificado pelo CPF. Só quando o registro não tem CPF cai para o nome.
 */
export const PACIENTE_TESTE_NOME = "GUILHERME SANTOS"
export const PACIENTE_TESTE_CPF = "12345678999"

const normalizar = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toUpperCase()

export const ehPacienteTeste = (nome?: string | null, cpf?: string | null) => {
  const d = (cpf ?? "").replace(/\D/g, "")
  if (d) return d === PACIENTE_TESTE_CPF
  return !!nome && normalizar(nome) === PACIENTE_TESTE_NOME
}

/** Para listas de agendamentos/consultas: tira o paciente teste. */
export const semPacienteTeste = <T extends { patient_name?: string | null; cpf?: string | null }>(l: T[]) =>
  l.filter(x => !ehPacienteTeste(x.patient_name, x.cpf))
