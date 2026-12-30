import { useEffect, useState } from "react"
import { createBrowserClient } from "@supabase/ssr"
import { ehPacienteTeste } from "@/lib/paciente-teste"

/** Um atendimento feito por alguém fora das internações (que já vêm do contexto). */
export type Producao = { nome: string; data: string; modulo: "Exames" | "Consultas" | "Entregas" }

async function tudo(pagina: (de: number, ate: number) => PromiseLike<{ data: any[] | null; error: unknown }>) {
  const linhas: any[] = []
  for (let de = 0; ; de += 1000) {
    const { data, error } = await pagina(de, de + 999)
    if (error) throw error
    linhas.push(...(data || []))
    if ((data || []).length < 1000) return linhas
  }
}

// Registros antigos de exame gravaram "LOGADO" no lugar do nome: não dá para saber de quem são
const semNome = (n?: string | null) => !n?.trim() || n.trim().toUpperCase() === "LOGADO"
const dia = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString("en-CA") : "")

/** Produção em Exames, Consultas/Retornos e Entregas, por quem fez. */
export function useProducao() {
  const [dados, setDados] = useState<{ itens: Producao[]; semNome: number; erro: boolean }>({ itens: [], semNome: 0, erro: false })
  useEffect(() => {
    let vivo = true
    const db = createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!)
    Promise.all([
      tudo((de, ate) => db.from("exam_appointments").select("patient_name, cpf, status, receptionist_name, created_at, result_delivered, result_delivered_by, result_delivered_at").order("id").range(de, ate)),
      tudo((de, ate) => db.from("consultations").select("patient_name, cpf, receptionist_name, created_at").order("id").range(de, ate)),
    ]).then(([exames, consultas]) => {
      const itens: Producao[] = []
      let perdidos = 0
      const somar = (nome: string | null, data: string | null, modulo: Producao["modulo"]) => {
        if (semNome(nome)) perdidos++
        else itens.push({ nome: nome!, data: dia(data), modulo })
      }
      for (const e of exames) {
        if (ehPacienteTeste(e.patient_name, e.cpf)) continue
        if (e.status !== "cancelado") somar(e.receptionist_name, e.created_at, "Exames")
        if (e.result_delivered) somar(e.result_delivered_by, e.result_delivered_at, "Entregas")
      }
      for (const c of consultas) if (!ehPacienteTeste(c.patient_name, c.cpf)) somar(c.receptionist_name, c.created_at, "Consultas")
      if (vivo) setDados({ itens, semNome: perdidos, erro: false })
    }).catch((e) => {
      console.error(e)
      if (vivo) setDados((d) => ({ ...d, erro: true }))
    })
    return () => { vivo = false }
  }, [])
  return dados
}
