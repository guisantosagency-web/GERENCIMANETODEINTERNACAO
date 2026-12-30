// Substituição da tabela "patients" pela importação de CSV, sem risco de base vazia:
// grava os novos primeiro e só apaga os antigos (id <= maior id anterior) se tudo foi gravado.
// Cadastros feitos por outra pessoa durante a importação têm id maior e são preservados.

const LOTE = 500

export async function substituirPacientes(db: any, linhas: Record<string, unknown>[]): Promise<any[]> {
  if (!linhas.length) throw new Error("Nenhum registro para importar. Nada foi alterado.")

  const ultimo = await db.from("patients").select("id").order("id", { ascending: false }).limit(1)
  if (ultimo.error) throw new Error("Não foi possível ler a base. Nada foi alterado.")
  const maiorId: number = ultimo.data?.[0]?.id ?? 0

  const gravados: any[] = []
  for (let i = 0; i < linhas.length; i += LOTE) {
    let res: { data: any[] | null; error: unknown }
    try {
      res = await db.from("patients").insert(linhas.slice(i, i + LOTE)).select()
    } catch (error) {
      res = { data: null, error }
    }
    if (res.error || !res.data) {
      await desfazer(db, gravados.map((p) => p.id))
      throw new Error("A gravação do arquivo falhou. Os pacientes anteriores foram mantidos.")
    }
    gravados.push(...res.data)
  }

  // Se apagar falhar, os novos ficam: duplicar é recuperável, perder dados não.
  const apagar = await db.from("patients").delete().lte("id", maiorId)
  if (apagar.error) {
    throw new Error("O arquivo foi gravado, mas os registros antigos não foram apagados. Há duplicados: não importe de novo antes de conferir.")
  }
  return gravados
}

async function desfazer(db: any, ids: number[]) {
  for (let i = 0; i < ids.length; i += LOTE) {
    let falhou = false
    try {
      falhou = !!(await db.from("patients").delete().in("id", ids.slice(i, i + LOTE))).error
    } catch {
      falhou = true
    }
    if (falhou) {
      throw new Error("A importação falhou no meio. Os pacientes anteriores foram mantidos, mas parte do arquivo ficou duplicada: confira antes de importar de novo.")
    }
  }
}
