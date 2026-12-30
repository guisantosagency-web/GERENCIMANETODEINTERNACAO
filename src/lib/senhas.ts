import { createBrowserClient } from "@supabase/ssr"

/** Atendimentos com senha. `guiche` é o nome da placa; `menu` é o acesso que pode chamar. */
export const SERVICOS = [
  { id: "consulta", nome: "Consulta", guiche: "Guichê de Consulta", menu: "consulta" },
  { id: "retorno", nome: "Retorno", guiche: "Guichê de Retorno", menu: "retorno" },
  { id: "triagem", nome: "Triagem", guiche: "Sala de Triagem", menu: "triagem" },
  { id: "exame", nome: "Exames", guiche: "Guichê de Exames", menu: "exames" },
  { id: "laudo", nome: "Receber exames", guiche: "Guichê de Exames", menu: "exames" },
  { id: "internacao", nome: "Internação", guiche: "Guichê de Internações", menu: "internacoes" },
] as const

export type ServicoId = (typeof SERVICOS)[number]["id"]

export interface Senha {
  id: string
  servico: ServicoId
  prioridade: boolean
  numero: number
  codigo: string
  status: "aguardando" | "chamada" | "atendida" | "faltou"
  chamada_em: string | null
  created_at: string
}

export const clienteSenhas = () =>
  createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!)

/** Data de hoje no fuso do Maranhão (a numeração reinicia por dia). */
export const hojeSenhas = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Fortaleza" }).format(new Date())
