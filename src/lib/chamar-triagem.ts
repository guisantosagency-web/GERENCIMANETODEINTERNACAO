import { createBrowserClient } from "@supabase/ssr"
import { avisar } from "@/lib/feedback"

/** Envia ao painel a chamada de um paciente para a sala de triagem. */
export async function chamarTriagem(paciente: string) {
  const nome = paciente.trim().toUpperCase()
  if (!nome) return avisar("Informe o nome do paciente para chamar.", "aviso")
  try {
    const db = createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!)
    const { error } = await db.from("chamadas").insert({ tipo: "triagem", paciente: nome, consultorio: "SALA DE TRIAGEM" })
    if (error) avisar("Não foi possível chamar. Confira se o script 019_chamada_triagem.sql foi rodado no banco.", "erro")
    else avisar(`${nome} chamado(a) no painel.`, "sucesso")
  } catch {
    avisar("Não foi possível chamar. Verifique a conexão.", "erro")
  }
}
