const CONHECIDOS = [
  "CAXIAS", "CODÓ", "TIMON", "COELHO NETO", "ALDEIAS ALTAS", "PEDREIRAS", "PARNARAMA", "SÃO JOÃO DO SOTER",
  "SENADOR ALEXANDRE COSTA", "BURITI BRAVO", "MATÕES", "AFONSO CUNHA", "DUQUE BACELAR", "SÃO FRANCISCO DO MARANHÃO",
  "BREJO", "BURITI", "CHAPADINHA", "PRESIDENTE DUTRA", "SÃO LUÍS", "TERESINA", "PERITORÓ", "CAMPO MAIOR", "SÃO JOÃO DOS PATOS",
  "BACABAL", "IMPERATRIZ", "BARRA DO CORDA", "COLINAS", "PASTOS BONS", "LAGO DA PEDRA", "FORTUNA", "GONÇALVES DIAS",
]
const sem = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z ]/g, " ").replace(/\s+/g, " ").trim()
const MAPA = new Map(CONHECIDOS.map(c => [sem(c), c]))

function dist(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  return d[a.length][b.length]
}

/** Padroniza o nome do município: remove UF, acentos faltando e erros de digitação leves. */
export function normalizarMunicipio(bruto: any): string {
  let t = sem(String(bruto ?? ""))
  if (!t || /^(NAO INFORMADO|NI|N I|NAO SABE|SEM INFORMACAO|NULL|UNDEFINED)$/.test(t)) return "NÃO INFORMADO"
  t = t.replace(/\b(MA|MARANHAO)$/, "").replace(/\bSAO JOAO SOTER\b/, "SAO JOAO DO SOTER").trim()
  if (/^(CX|C X|CAX)$/.test(t)) return "CAXIAS" // abreviação usada na recepção
  const direto = MAPA.get(t)
  if (direto) return direto
  let melhor: string | null = null, md = 99
  for (const [k, v] of MAPA) { const x = dist(t, k); if (x < md) { md = x; melhor = v } }
  if (melhor && t.length >= 5 && md <= (t.length >= 8 ? 2 : 1)) return melhor
  return t
}
