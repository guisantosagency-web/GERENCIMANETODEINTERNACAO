/** Lê todas as linhas de uma consulta do Supabase, 1000 por vez (o servidor limita cada resposta). */
export async function lerTudo<T = any>(montar: () => any, passo = 1000): Promise<T[]> {
  const todas: T[] = []
  for (let de = 0; de < 100000; de += passo) {
    const { data, error } = await montar().range(de, de + passo - 1)
    if (error) throw error
    todas.push(...(data || []))
    if (!data || data.length < passo) break
  }
  return todas
}
