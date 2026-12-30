"use client"

import { useState, useMemo } from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Badge } from "@/components/ui/badge"
import { FileSpreadsheet, Download, Filter } from "lucide-react"
import type { Patient } from "@/lib/data"
import { Selo, ICONES } from "@/components/pagina"

interface ExportCSVModalProps {
  patients: Patient[]
  selectedCity: string | null
  selectedDestination: string | null
  selectedMonth: string | null
  selectedYear: string | null
}

export function ExportCSVModal({
  patients,
  selectedCity,
  selectedDestination,
  selectedMonth,
  selectedYear,
}: ExportCSVModalProps) {
  const [open, setOpen] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const [isExportingFull, setIsExportingFull] = useState(false)

  const hasFilters = selectedCity || selectedDestination || selectedMonth || selectedYear

  const filteredPatients = useMemo(() => {
    return patients.filter((p) => {
      if (selectedCity && p.cidadeOrigem !== selectedCity) return false
      if (selectedDestination && p.destino !== selectedDestination) return false
      if (selectedMonth) {
        const monthMap: Record<string, string[]> = {
          Janeiro: ["01"],
          Fevereiro: ["02"],
          Março: ["03"],
          Abril: ["04"],
          Maio: ["05"],
          Junho: ["06"],
          Julho: ["07"],
          Agosto: ["08"],
          Setembro: ["09"],
          Outubro: ["10"],
          Novembro: ["11"],
          Dezembro: ["12"],
        }
        const monthNums = monthMap[selectedMonth] || []
        const dataMonth = p.data.split(".")[1]
        if (!monthNums.includes(dataMonth)) return false
      }
      if (selectedYear) {
        const yearMatch = p.data.match(/\d{4}/) || p.data.match(/(\d{2})$/)
        const dataYear = yearMatch ? (yearMatch[0].length === 2 ? `20${yearMatch[0]}` : yearMatch[0]) : ""
        if (dataYear !== selectedYear) return false
      }
      return true
    })
  }, [patients, selectedCity, selectedDestination, selectedMonth, selectedYear])

  const exportToCSV = () => {
    setIsExporting(true)

    const headers = [
      "Ordem",
      "Data",
      "Paciente",
      "CPF",
      "Cidade Origem",
      "Horário",
      "Leito",
      "SUS",
      "Data Nascimento",
      "Idade",
      "Procedência",
      "Destino",
      "Prontuário",
      "Médico",
      "Procedimento",
        "Recepcionista",
        "Estado",
        "Telefone",
      ]


      const csvContent = [
        headers.join(";"),
        ...[...filteredPatients]
          .sort((a, b) => (Number(a.ordem) || 0) - (Number(b.ordem) || 0))
          .map((p) =>
          [
            p.ordem,
            p.data,
            p.paciente,
            p.cpf || "",
            p.cidadeOrigem,
            p.horario,
            p.leito,
            p.sus,
            p.dataNascimento,
            p.idade,
            p.procedencia,
            p.destino,
            p.prontuario,
            p.medico,
            p.procedimento,
            p.recepcionista,
            p.estado || "MA",
            p.telefone || "",
          ].join(";"),
        ),
    ].join("\n")

    const blob = new Blob(["\ufeff" + csvContent], { type: "text/csv;charset=utf-8;" })
    const link = document.createElement("a")
    link.href = URL.createObjectURL(blob)

    const filterParts = []
    if (selectedMonth) filterParts.push(selectedMonth.toLowerCase())
    if (selectedYear) filterParts.push(selectedYear)
    if (selectedCity) filterParts.push(selectedCity.replace(/[^a-zA-Z0-9]/g, "_").toLowerCase())
    if (selectedDestination) filterParts.push(selectedDestination.replace(/[^a-zA-Z0-9]/g, "_").toLowerCase())

    const fileName =
      filterParts.length > 0
        ? `internacoes_${filterParts.join("_")}_${new Date().toISOString().split("T")[0]}.csv`
        : `internacoes_completo_${new Date().toISOString().split("T")[0]}.csv`

    link.download = fileName
    link.click()

    setTimeout(() => {
      setIsExporting(false)
      setOpen(false)
    }, 500)
  }

  const exportFullCSV = () => {
    setIsExportingFull(true)

    const headers = [
      "ID",
      "Ordem",
      "Data",
      "Horário",
      "Paciente",
      "CPF",
      "RG",
      "Data Nascimento",
      "Idade",
      "Sexo",
      "Estado Civil",
      "Mãe",
      "Pai",
      "Telefone",
      "CEP",
      "Endereço",
      "Bairro",
      "Cidade Origem",
      "Estado",
      "Município Nascimento",
      "Leito",
      "SUS",
      "Procedência",
      "Residência",
      "Destino",
      "Prontuário",
      "Médico",
      "Procedimento",
      "Recepcionista"
    ]

    const csvContent = [
      headers.join(";"),
      ...[...filteredPatients]
        .sort((a, b) => (Number(a.ordem) || 0) - (Number(b.ordem) || 0))
        .map((p) =>
          [
            p.id,
            p.ordem || "",
            p.data || "",
            p.horario || "",
            p.paciente || "",
            p.cpf || "",
            p.rg || "",
            p.dataNascimento || "",
            p.idade || "",
            p.sexo || "",
            p.estadoCivil || "",
            p.mae || "",
            p.pai || "",
            p.telefone || "",
            p.cep || "",
            p.endereco || "",
            p.bairro || "",
            p.cidadeOrigem || "",
            p.estado || "MA",
            p.municipioNascimento || "",
            p.leito || "",
            p.sus || "",
            p.procedencia || "",
            p.isResidencia ? "Sim" : "Não",
            p.destino || "",
            p.prontuario || "",
            p.medico || "",
            p.procedimento || "",
            p.recepcionista || ""
          ].join(";"),
        ),
    ].join("\n")

    const blob = new Blob(["\ufeff" + csvContent], { type: "text/csv;charset=utf-8;" })
    const link = document.createElement("a")
    link.href = URL.createObjectURL(blob)

    const filterParts = []
    if (selectedMonth) filterParts.push(selectedMonth.toLowerCase())
    if (selectedYear) filterParts.push(selectedYear)
    if (selectedCity) filterParts.push(selectedCity.replace(/[^a-zA-Z0-9]/g, "_").toLowerCase())
    if (selectedDestination) filterParts.push(selectedDestination.replace(/[^a-zA-Z0-9]/g, "_").toLowerCase())

    const fileName =
      filterParts.length > 0
        ? `dados_gerais_pacientes_${filterParts.join("_")}_${new Date().toISOString().split("T")[0]}.csv`
        : `dados_gerais_pacientes_completo_${new Date().toISOString().split("T")[0]}.csv`

    link.download = fileName
    link.click()

    setTimeout(() => {
      setIsExportingFull(false)
      setOpen(false)
    }, 500)
  }


  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          className="gap-2"
        >
          <FileSpreadsheet className="h-4 w-4" />
          Exportar CSV
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[560px] max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-3 text-left">
            <Selo icon={ICONES.exportar} />
            <div>
              <DialogTitle className="text-base">Exportar para CSV</DialogTitle>
              <DialogDescription>Exportar dados com base nos filtros aplicados</DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Resumo: quantidade + filtros */}
        <div className="grid sm:grid-cols-[10rem_1fr] gap-3">
          <div className="rounded-2xl border p-4">
            <p className="text-xs text-muted-foreground">Registros a exportar</p>
            <p className="text-3xl font-semibold tabular-nums">{filteredPatients.length}</p>
          </div>
          <div className="rounded-2xl border p-4 space-y-2">
            <p className="flex items-center gap-2 text-sm font-medium">
              <Filter aria-hidden className="h-4 w-4 text-muted-foreground" />
              Filtros aplicados
            </p>
            {hasFilters ? (
              <div className="flex flex-wrap gap-2">
                {selectedCity && <Badge variant="secondary">Cidade: {selectedCity}</Badge>}
                {selectedDestination && <Badge variant="secondary">Destino: {selectedDestination}</Badge>}
                {selectedMonth && <Badge variant="secondary">Mês: {selectedMonth}</Badge>}
                {selectedYear && <Badge variant="secondary">Ano: {selectedYear}</Badge>}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Nenhum filtro aplicado - todos os dados serão exportados</p>
            )}
          </div>
        </div>

        {/* Dois formatos, lado a lado */}
        <div className="grid sm:grid-cols-2 gap-3">
          <div className="rounded-2xl border p-4 flex flex-col gap-3">
            <div>
              <p className="flex items-center gap-2 text-sm font-semibold"><FileSpreadsheet aria-hidden className="h-4 w-4" />Arquivo CSV</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Ordem, Data, Paciente, CPF, Cidade, Horário, Leito, SUS, Nascimento, Idade, Procedência, Destino, Prontuário, Médico, Procedimento, Recepcionista, Estado, Telefone
              </p>
            </div>
            <Button onClick={exportToCSV} disabled={filteredPatients.length === 0 || isExporting} className="mt-auto gap-2">
              {isExporting ? (
                <><div className="h-4 w-4 border-2 border-current border-t-transparent rounded-full animate-spin" />Exportando...</>
              ) : (
                <><Download aria-hidden className="h-4 w-4" />Baixar CSV</>
              )}
            </Button>
          </div>
          <div className="rounded-2xl border p-4 flex flex-col gap-3">
            <div>
              <p className="flex items-center gap-2 text-sm font-semibold"><FileSpreadsheet aria-hidden className="h-4 w-4" />Dados gerais</p>
              <p className="mt-1 text-xs text-muted-foreground">Todas as colunas do cadastro, incluindo documentos, filiação e endereço.</p>
            </div>
            <Button onClick={exportFullCSV} disabled={filteredPatients.length === 0 || isExportingFull} variant="outline" className="mt-auto gap-2">
              {isExportingFull ? (
                <><div className="h-4 w-4 border-2 border-current border-t-transparent rounded-full animate-spin" />Gerando...</>
              ) : (
                <><FileSpreadsheet aria-hidden className="h-4 w-4" />DadosPacienteGeral</>
              )}
            </Button>
          </div>
        </div>

        <div className="flex justify-end">
          <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
