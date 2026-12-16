/** Máscaras de entrada. CPF e telefone ficam formatados; o cartão SUS é guardado só com números. */
export const soDigitos = (v?: string | null) => (v ?? "").replace(/\D/g, "")

export const maskCPF = (v?: string | null) => {
  const d = soDigitos(v).slice(0, 11)
  if (d.length <= 3) return d
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`
}

/** Só para exibir: 000 0000 0000 0000 */
export const maskCNS = (v?: string | null) => {
  const d = soDigitos(v).slice(0, 15)
  return [d.slice(0, 3), d.slice(3, 7), d.slice(7, 11), d.slice(11, 15)].filter(Boolean).join(" ")
}

export const maskTel = (v?: string | null) => {
  const d = soDigitos(v).slice(0, 11)
  if (d.length <= 2) return d
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
}
