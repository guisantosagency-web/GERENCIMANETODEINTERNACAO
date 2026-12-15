import { createBrowserClient } from "@supabase/ssr"
import type { Patient } from "@/lib/data"

export type OrdemPacientes = "recentes" | "nome"

let cliente: ReturnType<typeof createBrowserClient> | null = null
const db = () => (cliente ||= createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!))

const mapear = (p: any): Patient => ({
  id: p.id, ordem: p.ordem, data: p.data, paciente: p.paciente,
  cidadeOrigem: p.cidade_origem || "", estado: p.estado || "MA", horario: p.horario || "", leito: p.leito || "",
  sus: p.sus || "", cpf: p.cpf || "", dataNascimento: p.data_nascimento || "", idade: p.idade || "",
  procedencia: p.procedencia || "", isResidencia: p.is_residencia || false, destino: p.destino || "",
  prontuario: p.prontuario, medico: p.medico || "", procedimento: p.procedimento || "",
  recepcionista: p.recepcionista || "", telefone: p.telefone || "", mae: p.mae || "", pai: p.pai || "",
  estadoCivil: p.estado_civil || "", rg: p.rg || "", sexo: p.sexo || "",
  municipioNascimento: p.municipio_nascimento || "", endereco: p.endereco || "", bairro: p.bairro || "", cep: p.cep || "",
})

/** Uma página de pacientes, com busca e ordenação feitas no banco (só traz o que aparece na tela). */
export async function buscarPaginaPacientes(o: { termo: string; ordem: OrdemPacientes; pagina: number; porPagina: number }) {
  const limpo = o.termo.trim().replace(/[,()%*\\]/g, " ").replace(/\s+/g, " ")
  let q = db().from("patients").select("*", { count: "exact" })
  if (limpo) {
    const filtros = [`paciente.ilike.%${limpo}%`, `cpf.ilike.%${limpo}%`, `sus.ilike.%${limpo}%`, `telefone.ilike.%${limpo}%`]
    const dig = limpo.replace(/\D/g, "")
    if (dig.length >= 3) {
      // CPF/telefone são gravados formatados: "43169767372" precisa achar "431.697.673-72"
      const padrao = dig.split("").join("%")
      filtros.push(`cpf.ilike.%${padrao}%`, `sus.ilike.%${padrao}%`, `telefone.ilike.%${padrao}%`)
    }
    q = q.or(filtros.join(","))
  }
  q = o.ordem === "nome" ? q.order("paciente", { ascending: true }) : q.order("id", { ascending: false })
  const de = o.pagina * o.porPagina
  const { data, count, error } = await q.range(de, de + o.porPagina - 1)
  if (error) throw error
  return { linhas: (data || []).map(mapear), total: count ?? 0 }
}
