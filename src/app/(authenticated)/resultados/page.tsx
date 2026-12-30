"use client"
import ResultadosTab from "../recepcao/exames/resultados-tab"
import { CabecalhoPagina, ICONES } from "@/components/pagina"

export default function ResultadosPage() {
  return (
    <div className="space-y-4">
      <CabecalhoPagina icon={ICONES.entrega} titulo="Entrega de Exames" descricao="Controle de entrega de resultados aos pacientes." />
      <ResultadosTab />
    </div>
  )
}
