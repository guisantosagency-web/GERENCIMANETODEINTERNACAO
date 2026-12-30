"use client"

import { useState, useMemo, useEffect, useRef } from "react"
import { useAuth } from "@/lib/auth-context"
import type { Patient } from "@/lib/data"
import { PatientTable } from "@/components/patient-table"
import { EditPatientModal } from "@/components/edit-patient-modal"
import { AddPatientModal } from "@/components/add-patient-modal"
import { FilterButtons } from "@/components/filter-buttons"
import { ExportPDFModal } from "@/components/export-pdf-modal"
import { ExportCSVModal } from "@/components/export-csv-modal"
import { ImportCSVModal } from "@/components/import-csv-modal"
import { CabecalhoPagina, ICONES } from "@/components/pagina"
import { useDestaque, type VazioListagem } from "@/components/listagem"
import { avisar } from "@/lib/feedback"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Baby, MapPin, Home, Search } from "lucide-react"
import { cn } from "@/lib/utils"

export default function InternacoesPage() {
  const { patients, updatePatient, addPatient, isLoading } = useAuth()
  const [editingPatient, setEditingPatient] = useState<Patient | null>(null)
  const [isEditModalOpen, setIsEditModalOpen] = useState(false)
  const [destaque, destacar] = useDestaque()
  // Ids existentes antes de um cadastro, para destacar a linha nova quando ela aparecer
  const idsAntes = useRef<Set<Patient["id"]> | null>(null)
  const [search, setSearch] = useState("")

  const [selectedCity, setSelectedCity] = useState<string | null>(null)
  const [selectedDestination, setSelectedDestination] = useState<string | null>(null)
  const [selectedProcedencia, setSelectedProcedencia] = useState<string | null>(null)
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null)
  const [selectedYear, setSelectedYear] = useState<string | null>(null)

  // Initialize filters with current month and year
  useEffect(() => {
    const now = new Date()
    const monthNames = [
      "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
      "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"
    ]
    setSelectedMonth(monthNames[now.getMonth()])
    setSelectedYear(now.getFullYear().toString())
  }, [])

  const handleShowAll = () => {
    setSelectedCity(null)
    setSelectedDestination(null)
    setSelectedProcedencia(null)
    setSelectedMonth(null)
    setSelectedYear(null)
    setSearch("")
  }

  const cities = useMemo(() => {
    return [...new Set(patients.map((p) => p.cidadeOrigem).filter(Boolean))].sort()
  }, [patients])

  const destinations = useMemo(() => {
    return [...new Set(patients.map((p) => p.destino).filter(Boolean))].sort()
  }, [patients])

  const procedencias = useMemo(() => {
    return [...new Set(patients.map((p) => p.procedencia).filter(Boolean))].sort()
  }, [patients])

  const months = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"]
  const years = [...new Set(["2024", "2025", "2026", String(new Date().getFullYear())])]

  const filteredPatients = useMemo(() => {
    return patients.filter((p) => {
      if (selectedCity && p.cidadeOrigem !== selectedCity) return false
      if (selectedDestination && p.destino !== selectedDestination) return false
      if (selectedProcedencia && p.procedencia !== selectedProcedencia) return false

      const dataParts = p.data.includes(".") ? p.data.split(".") : p.data.split("/")

      if (selectedMonth) {
        const monthMap: Record<string, string> = {
          Janeiro: "01", Fevereiro: "02", Março: "03", Abril: "04", Maio: "05", Junho: "06",
          Julho: "07", Agosto: "08", Setembro: "09", Outubro: "10", Novembro: "11", Dezembro: "12",
        }
        const monthNum = monthMap[selectedMonth]
        const dataMonth = dataParts[1]?.padStart(2, "0")
        if (dataMonth !== monthNum) return false
      }

      if (selectedYear) {
        const dataYear = dataParts[2]?.length === 2 ? `20${dataParts[2]}` : dataParts[2]
        if (dataYear !== selectedYear) return false
      }
      return true
    })
  }, [patients, selectedCity, selectedDestination, selectedProcedencia, selectedMonth, selectedYear])

  const stats = useMemo(() => {
    const childrenCount = filteredPatients.filter((p) => {
      const age = Number.parseInt(String(p.idade).replace(/\D/g, ""))
      return age <= 13   // sem idade informada não conta como criança
    }).length

    const utiCount = filteredPatients.filter((p) => (p.leito || "").toUpperCase().includes("UTI") || (p.destino || "").toUpperCase().includes("UTI")).length
    const citiesCount = new Set(filteredPatients.map((p) => p.cidadeOrigem).filter(Boolean)).size
    const residenciaCount = filteredPatients.filter((p) => p.isResidencia || (p.procedencia || "").toUpperCase().includes("RESID") || (p.procedencia || "").toUpperCase() === "CASA").length

    return { childrenCount, utiCount, citiesCount, residenciaCount, total: filteredPatients.length }
  }, [filteredPatients])

  // Origens mais frequentes dentro dos filtros atuais (lista lateral)
  const topCidades = useMemo(() => {
    const contagem = new Map<string, number>()
    filteredPatients.forEach((p) => { if (p.cidadeOrigem) contagem.set(p.cidadeOrigem, (contagem.get(p.cidadeOrigem) || 0) + 1) })
    return [...contagem].sort((a, b) => b[1] - a[1]).slice(0, 4)
  }, [filteredPatients])

  const handleEdit = (patient: Patient) => {
    setEditingPatient(patient)
    setIsEditModalOpen(true)
  }

  const handleSave = async (updatedPatient: Patient) => {
    const r = await updatePatient(updatedPatient)
    if (r.success) {
      destacar(updatedPatient.id)
      avisar(`Internação de ${updatedPatient.paciente} atualizada.`, "sucesso")
    } else avisar(r.message, "erro")
    return r
  }

  const handleAddPatient = async (newPatient: Omit<Patient, "id">) => {
    idsAntes.current = new Set(patients.map((p) => p.id))
    const r = await addPatient(newPatient)
    if (!r.success) {
      idsAntes.current = null
      avisar(r.message, "erro")
    } else if (r.message === "Sucesso offline!") {
      avisar("Sem conexão com o banco: o cadastro de " + newPatient.paciente + " ficou salvo só neste navegador.", "aviso")
    } else avisar(`Internação de ${newPatient.paciente} cadastrada.`, "sucesso")
    return r
  }

  useEffect(() => {
    if (!idsAntes.current) return
    const novo = patients.find((p) => !idsAntes.current!.has(p.id))
    if (!novo) return
    idsAntes.current = null
    destacar(novo.id)
  }, [patients, destacar])

  // Estado vazio: diz o período filtrado e oferece como ampliar
  const periodo = selectedMonth && selectedYear ? `${selectedMonth}/${selectedYear}` : selectedMonth ? `${selectedMonth} (todos os anos)` : selectedYear ? `o ano de ${selectedYear}` : null
  const filtrosAtivos = [
    selectedMonth && `Mês: ${selectedMonth}`,
    selectedYear && `Ano: ${selectedYear}`,
    selectedCity && `Cidade: ${selectedCity}`,
    selectedDestination && `Destino: ${selectedDestination}`,
    selectedProcedencia && `Procedência: ${selectedProcedencia}`,
    search && `Busca: ${search}`,
  ].filter(Boolean) as string[]

  const vazio: VazioListagem = filtrosAtivos.length === 0
    ? { icon: ICONES.internacoes, titulo: "Nenhuma internação registrada", dica: "Use o botão de novo paciente, no topo da tela, para registrar a primeira." }
    : {
      icon: ICONES.internacoes,
      titulo: periodo ? `Nenhuma internação em ${periodo}` : "Nenhuma internação nesses filtros",
      dica: (
        <>
          <span className="block">{periodo ? `A lista está filtrada por ${periodo}.` : "Amplie a busca para ver outros registros."}</span>
          {((selectedMonth && selectedYear) || search) && (
            <span className="mt-3 flex flex-wrap justify-center gap-2">
              {selectedMonth && selectedYear && <Button variant="outline" className="h-10 rounded-lg" onClick={() => setSelectedMonth(null)}>Ver o ano de {selectedYear} inteiro</Button>}
              {search && <Button variant="outline" className="h-10 rounded-lg" onClick={() => setSearch("")}>Limpar busca</Button>}
            </span>
          )}
        </>
      ),
      filtros: filtrosAtivos,
      acao: { rotulo: "Ver tudo", onClick: handleShowAll },
    }

  return (
    <div className="space-y-4 pb-16">
      <CabecalhoPagina icon={ICONES.internacoes} titulo="Internações" descricao="Pacientes internados, filtros e fichas" acoes={
        <>
          <ImportCSVModal />
          <ExportPDFModal patients={patients} />
          <ExportCSVModal
            patients={filteredPatients}
            selectedCity={selectedCity}
            selectedDestination={selectedDestination}
            selectedMonth={selectedMonth}
            selectedYear={selectedYear}
          />
          <AddPatientModal onAdd={handleAddPatient} nextOrdem={patients.length + 1} />
        </>
      } />

      {/* Faixa compacta: a lista precisa aparecer logo no alto */}
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {[
          { rotulo: "Total nos filtros", valor: stats.total, icon: ICONES.internacoes, principal: true },
          { rotulo: "Crianças (0 a 13)", valor: stats.childrenCount, icon: Baby },
          { rotulo: "UTI", valor: stats.utiCount, icon: ICONES.uti },
          { rotulo: "Cidades de origem", valor: stats.citiesCount, icon: MapPin },
          { rotulo: "Vieram de casa", valor: stats.residenciaCount, icon: Home },
        ].map(({ rotulo, valor, icon: Icon, principal }) => (
          <div key={rotulo} className={cn("flex min-w-0 items-center gap-3 rounded-2xl p-3", principal ? "bg-primary text-primary-foreground max-md:col-span-2" : "bg-card")}>
            <Icon aria-hidden className={cn("h-10 w-10 shrink-0 rounded-xl p-2.5", principal ? "bg-white text-primary" : "bg-brand-soft text-primary")} />
            <div className="flex min-w-0 flex-col-reverse">
              <dt className="truncate text-xs font-medium">{rotulo}</dt>
              <dd className="text-xl font-semibold tabular-nums leading-tight">{valor}</dd>
            </div>
          </div>
        ))}
      </dl>

      {topCidades.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          <span className="shrink-0 text-xs font-medium text-muted-foreground">De onde vêm:</span>
          {topCidades.map(([cidade, qtd]) => (
            <button key={cidade} type="button" aria-pressed={selectedCity === cidade} onClick={() => setSelectedCity(selectedCity === cidade ? null : cidade)}
              className={cn("inline-flex h-8 shrink-0 items-center gap-2 rounded-full px-3 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring", selectedCity === cidade ? "bg-primary text-primary-foreground" : "bg-card hover:bg-brand-soft")}>
              {cidade} <b className="tabular-nums">{qtd}</b>
            </button>
          ))}
        </div>
      )}

      {/* Lista com busca e filtros no próprio cabeçalho */}
      <PatientTable
        patients={filteredPatients}
        onEdit={handleEdit}
        showActions={true}
        search={search}
        carregando={isLoading && patients.length === 0}
        destaque={destaque}
        chaveFiltro={[selectedMonth, selectedYear, selectedCity, selectedDestination, selectedProcedencia].join("|")}
        vazio={vazio}
        cabecalho={
          <div className="space-y-3 p-4">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-base font-semibold text-foreground">Pacientes internados</h2>
              <span className="rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand-strong tabular-nums">{filteredPatients.length} filtrados</span>
              <div className="relative order-last w-full min-w-0 sm:order-none sm:ml-auto sm:w-72">
                <Search aria-hidden className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  aria-label="Buscar paciente"
                  placeholder="Buscar..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-10 h-10 rounded-full bg-muted text-sm w-full"
                />
              </div>
              <Button onClick={handleShowAll} variant="outline" className="ml-auto h-10 rounded-full sm:ml-0">
                Mostrar tudo
              </Button>
            </div>
            <FilterButtons
              cities={cities}
              destinations={destinations}
              procedencias={procedencias}
              months={months}
              years={years}
              selectedCity={selectedCity}
              selectedDestination={selectedDestination}
              selectedProcedencia={selectedProcedencia}
              selectedMonth={selectedMonth}
              selectedYear={selectedYear}
              onCityChange={setSelectedCity}
              onDestinationChange={setSelectedDestination}
              onProcedenciaChange={setSelectedProcedencia}
              onMonthChange={setSelectedMonth}
              onYearChange={setSelectedYear}
            />
          </div>
        }
      />

      <EditPatientModal
        patient={editingPatient}
        isOpen={isEditModalOpen}
        onClose={() => {
          setIsEditModalOpen(false)
          setEditingPatient(null)
        }}
        onSave={handleSave}
      />
    </div>
  )
}
