"use client"

import type React from "react"
import { maskCNS, soDigitos } from "@/lib/mascaras"
import { useState, useEffect, useMemo, useRef } from "react"
import { confirmar } from "@/lib/feedback"
import { mesmoPaciente } from "@/lib/regras-exames"
import type { Patient } from "@/lib/data"
import { useAuth } from "@/lib/auth-context"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Plus, Check, ChevronsUpDown, AlertCircle, Home, CheckCircle, Calendar, Clock, User, ClipboardList, Stethoscope, Search, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { estados } from "@/lib/brazil-cities"
import { calculateAge } from "@/lib/utils"
import { fetchMunicipiosByEstado } from "@/lib/ibge"
import { createBrowserClient } from "@supabase/ssr"
import { format } from "date-fns"
import { toast } from "sonner"
import { Secao } from "@/components/central-dashboards/ui"
import { Etapas, Selo, ICONES } from "@/components/pagina"
import { PatientSearchInput } from "@/components/patient-search-input"
import type { MasterPatient } from "@/lib/patient-search"

interface AddPatientModalProps {
  onAdd: (patient: Omit<Patient, "id">) => Promise<{ success: boolean; message: string }>
  nextOrdem: number
}

/** DD/MM/AAAA que existe no calendário (31/02 não passa). */
const dataValida = (v: string) => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(v)
  if (!m) return false
  const d = new Date(+m[3], +m[2] - 1, +m[1])
  return d.getDate() === +m[1] && d.getMonth() === +m[2] - 1 && +m[3] > 1900
}

const DESTINOS = ["UTI", "ENFERMARIA", "CENTRO CIRÚRGICO", "OBSERVAÇÃO", "ALTA"]

export function AddPatientModal({ onAdd, nextOrdem }: AddPatientModalProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [openCity, setOpenCity] = useState(false)
  const [openDoctor, setOpenDoctor] = useState(false)
  const [openProcedencia, setOpenProcedencia] = useState(false)
  const [newProcedenciaName, setNewProcedenciaName] = useState("")
  const [showAddProcedencia, setShowAddProcedencia] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isResidencia, setIsResidencia] = useState(false)

  const { patients, doctors, receptionists, checkProntuarioExists, generateNextProntuario, procedencias, addProcedencia } = useAuth()
  const [municipiosIBGE, setMunicipiosIBGE] = useState<string[]>([])
  const [isLoadingMunicipios, setIsLoadingMunicipios] = useState(false)
  
  const supabase = useMemo(() => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!), [])

  const [formData, setFormData] = useState({
    paciente: "",
    data: new Date().toLocaleDateString("pt-BR"),
    horario: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
    estado: "MA",
    cidadeOrigem: "",
    leito: "",
    sus: "",
    cpf: "",
    dataNascimento: "",
    idade: "",
    prontuario: "",
    procedencia: "",
    destino: "CENTRO CIRÚRGICO",
    medico: "PLANTONISTA",
    procedimento: "",
    recepcionista: "",
    telefone: "",
  })



  useEffect(() => {
    async function loadMunicipios() {
      if (formData.estado) {
        setIsLoadingMunicipios(true)
        const cities = await fetchMunicipiosByEstado(formData.estado)
        setMunicipiosIBGE(cities)
        setIsLoadingMunicipios(false)
      } else {
        setMunicipiosIBGE([])
      }
    }
    loadMunicipios()
  }, [formData.estado])

  const handleEstadoChange = (sigla: string) => {
    setFormData((prev) => ({ ...prev, estado: sigla, cidadeOrigem: "" }))
    setError(null)
  }

  const handleChange = (field: string, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }))
    setError(null)

    if (field === "dataNascimento") {
      const calculatedAge = calculateAge(value)
      setFormData((prev) => ({ ...prev, dataNascimento: value, idade: calculatedAge }))
    }
  }

  const formatDate = (value: string) => {
    const numbers = value.replace(/\D/g, "")
    if (numbers.length <= 2) return numbers
    if (numbers.length <= 4) return `${numbers.slice(0, 2)}/${numbers.slice(2)}`
    return `${numbers.slice(0, 2)}/${numbers.slice(2, 4)}/${numbers.slice(4, 8)}`
  }

  const formatCPF = (value: string) => {
    const numbers = value.replace(/\D/g, "")
    if (numbers.length <= 3) return numbers
    if (numbers.length <= 6) return `${numbers.slice(0, 3)}.${numbers.slice(3)}`
    if (numbers.length <= 9) return `${numbers.slice(0, 3)}.${numbers.slice(3, 6)}.${numbers.slice(6)}`
    return `${numbers.slice(0, 3)}.${numbers.slice(3, 6)}.${numbers.slice(6, 9)}-${numbers.slice(9, 11)}`
  }

  const formatPhone = (value: string) => {
    const numbers = value.replace(/\D/g, "")
    if (numbers.length <= 2) return numbers
    if (numbers.length <= 7) return `(${numbers.slice(0, 2)}) ${numbers.slice(2)}`
    return `(${numbers.slice(0, 2)}) ${numbers.slice(2, 7)}-${numbers.slice(7, 11)}`
  }

  const cadastroImportado = useRef(false)

  const selectMasterPatient = (p: MasterPatient) => {
    cadastroImportado.current = true
    setFormData(prev => ({
      ...prev,
      paciente: p.full_name.toUpperCase(),
      cpf: p.cpf || "",
      sus: p.sus || "",
      dataNascimento: p.data_nascimento
        ? p.data_nascimento.split('-').reverse().join('/')
        : "",
      idade: p.data_nascimento
        ? calculateAge(p.data_nascimento.split('-').reverse().join('/'))
        : "",
      telefone: p.telefone || "",
      estado: p.estado || "MA",
      cidadeOrigem: p.municipio || "",
    }))
    toast.success("Dados importados da base de pacientes!")
  }

  const resetForm = () => {
    setFormData({
      paciente: "",
      data: new Date().toLocaleDateString("pt-BR"),
      horario: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
      estado: "MA",
      cidadeOrigem: "",
      leito: "",
      sus: "",
      cpf: "",
      dataNascimento: "",
      idade: "",
      prontuario: "",
      procedencia: "",
      destino: "CENTRO CIRÚRGICO",
      medico: "PLANTONISTA",
      procedimento: "",
      recepcionista: "",
      telefone: "",
    })
    cadastroImportado.current = false
    setIsResidencia(false)
    setError(null)
    setSuccess(null)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSuccess(null)
    setIsSubmitting(true)

    try {
      if (!dataValida(formData.data) || (formData.dataNascimento && !dataValida(formData.dataNascimento))) {
        setError("Confira as datas: use DD/MM/AAAA.")
        setIsSubmitting(false)
        return
      }
      const jaTem = patients.some(p => p.data === formData.data && mesmoPaciente(
        { patient_name: p.paciente, cpf: p.cpf, sus: p.sus }, { patient_name: formData.paciente, cpf: formData.cpf, sus: formData.sus }))
      if (jaTem && !(await confirmar(`${formData.paciente} já tem uma internação registrada em ${formData.data}. Registrar outra?`))) {
        setIsSubmitting(false)
        return
      }

      // Gerar o prontuário no momento do clique para evitar duplicidade
      const nextProntuario = await generateNextProntuario()

      if (!formData.paciente || !formData.data) {
        setError("Por favor, preencha todos os campos obrigatórios (*).")
        setIsSubmitting(false)
        return
      }

      const result = await onAdd({
        ordem: nextOrdem,
        ...formData,
        prontuario: nextProntuario,
        procedencia: isResidencia ? "RESIDÊNCIA" : formData.procedencia,
        isResidencia,
      })

      setIsSubmitting(false)

      if (result.success) {
        setSuccess(result.message)
        setTimeout(() => {
          setIsOpen(false)
          resetForm()
        }, 1200)
      } else {
        setError(result.message)
      }
    } catch (err: any) {
      setIsSubmitting(false)
      setError("Erro inesperado ao salvar. Verifique sua conexão.")
      console.error(err)
    }
  }

  const handleAddProcedencia = async () => {
    if (newProcedenciaName.trim()) {
      await addProcedencia(newProcedenciaName.trim())
      handleChange("procedencia", newProcedenciaName.trim().toUpperCase())
      setNewProcedenciaName("")
      setShowAddProcedencia(false)
      setOpenProcedencia(false)
    }
  }

  // Índice das seções: avança conforme os campos obrigatórios de cada uma são preenchidos
  const completas = [
    !!formData.paciente,
    !!(formData.data && formData.horario && formData.cidadeOrigem && formData.leito),
    !!((isResidencia || formData.procedencia) && formData.destino && formData.medico && formData.recepcionista && formData.procedimento),
  ]
  const etapaAtual = completas.includes(false) ? completas.indexOf(false) : completas.length
  const irParaSecao = (i: number) => document.getElementById(`nova-internacao-${i}`)?.scrollIntoView({ block: "start", behavior: "smooth" })

  const doctorsList = doctors || []
  const receptionistsList = receptionists || []

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        setIsOpen(open)
        if (!open) resetForm()
      }}
    >
      <DialogTrigger asChild>
        <Button className="h-9 px-4 rounded-lg gap-2">
          <Plus className="h-5 w-5" />
          Nova Internação
        </Button>
      </DialogTrigger>
      <DialogContent className="popup-app sm:max-w-5xl max-h-[95dvh] overflow-hidden flex flex-col gap-0 p-0 rounded-2xl">
        <div className="p-4 sm:p-6 border-b border-border">
          <DialogHeader className="flex-row items-center gap-3 text-left">
            <Selo icon={ICONES.novoPaciente} />
            <div className="min-w-0">
              <DialogTitle className="text-xl font-semibold">Cadastrar Internação</DialogTitle>
              <p className="text-sm text-muted-foreground">Preencha os dados do paciente para iniciar o protocolo</p>
            </div>
          </DialogHeader>
        </div>

        <div className="min-h-0 flex-1 flex flex-col lg:grid lg:grid-cols-12">
        <div className="min-h-0 flex-1 lg:col-span-8 overflow-y-auto p-4 sm:p-6 space-y-4">
          <Etapas
            itens={[{ rotulo: "Identificação", icon: ICONES.paciente }, { rotulo: "Internação", icon: ICONES.data }, { rotulo: "Procedência e destino", icon: ICONES.procedencia }]}
            atual={etapaAtual}
            onSelecionar={irParaSecao}
          />
          {error && (
            <Alert variant="destructive" className="rounded-lg border-destructive/20 bg-destructive/5 animate-in shake-1">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription className="font-medium">{error}</AlertDescription>
            </Alert>
          )}

          {success && (
            <Alert className="rounded-lg border-emerald-500/20 bg-emerald-500/5 animate-in zoom-in-95">
              <CheckCircle className="h-4 w-4 text-emerald-600" />
              <AlertDescription className="text-emerald-700 font-medium">{success}</AlertDescription>
            </Alert>
          )}

          {/* Patient Search - busca em toda a base master_patients */}
          <PatientSearchInput
            onSelect={selectMasterPatient}
            label="Importar da Base de Pacientes"
            placeholder="Buscar por nome, CPF ou SUS na base unificada..."
            color="amber"
          />

          <form id="add-patient-form" onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-4">
              <div id="nova-internacao-0">
              <Secao icon={ICONES.paciente} titulo="Identificação do Paciente">
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="paciente" className="font-medium text-xs">Nome completo *</Label>
                    <Input
                      id="paciente"
                      value={formData.paciente}
                      onChange={(e) => {
                        // Nome redigitado: os dados do cadastro importado não valem mais
                        if (cadastroImportado.current) {
                          cadastroImportado.current = false
                          setFormData(p => ({ ...p, cpf: "", sus: "", dataNascimento: "", idade: "", telefone: "", cidadeOrigem: "" }))
                        }
                        handleChange("paciente", e.target.value.toUpperCase())
                      }}
                      required
                      placeholder="Ex: JOÃO DA SILVA SAURO"
                      className="h-10 rounded-lg font-medium bg-background focus:bg-background transition-all"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="prontuario" className="font-medium text-xs">Prontuário (ID) *</Label>
                    <div className="relative">
                      <Input
                        id="prontuario"
                        value={formData.prontuario || "GERADO AO SALVAR"}
                        readOnly
                        className="h-10 rounded-lg font-mono font-medium bg-muted/50 text-muted-foreground"
                      />
                      <Badge className="absolute right-3 top-1/2 -translate-y-1/2 bg-muted text-muted-foreground border-none text-xs font-medium">Automático</Badge>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="cpf" className="font-medium text-xs">CPF</Label>
                    <Input
                      id="cpf"
                      value={formData.cpf}
                      onChange={(e) => handleChange("cpf", formatCPF(e.target.value))}
                      placeholder="000.000.000-00"
                      maxLength={14}
                      className="h-10 rounded-lg font-medium"
                    />
                  </div>
                </div>


                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="dataNascimento" className="font-medium text-xs">Data de nascimento</Label>
                    <Input
                      id="dataNascimento"
                      value={formData.dataNascimento}
                      onChange={(e) => handleChange("dataNascimento", formatDate(e.target.value))}
                      placeholder="DD/MM/AAAA"
                      maxLength={10}
                      className="h-10 rounded-lg"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="idade" className="font-medium text-xs">Idade</Label>
                    <Input
                      id="idade"
                      value={formData.idade}
                      readOnly
                      placeholder="Cálculo automático"
                      className="h-10 rounded-lg bg-muted/50 font-medium text-foreground"
                    />
                  </div>
                </div>
              </div>
              </Secao>
              </div>


              <div id="nova-internacao-1">
              <Secao icon={ICONES.data} titulo="Detalhes da Internação">
              <div className="space-y-4">

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="data" className="font-medium text-xs">Data de internação *</Label>
                    <Input
                      id="data"
                      value={formData.data}
                      onChange={(e) => handleChange("data", formatDate(e.target.value))}
                      placeholder="DD/MM/AAAA"
                      maxLength={10}
                      required
                      className="h-10 rounded-lg font-medium"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="horario" className="font-medium text-xs">Horário *</Label>
                    <div className="relative">
                      <Input
                        id="horario"
                        value={formData.horario}
                        onChange={(e) => handleChange("horario", e.target.value)}
                        required
                        className="h-10 rounded-lg font-medium"
                      />
                      <Clock className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="font-medium text-xs">Estado *</Label>
                    <Select value={formData.estado} onValueChange={handleEstadoChange} required>
                      <SelectTrigger className="h-10 rounded-lg">
                        <SelectValue placeholder="Selecione..." />
                      </SelectTrigger>
                      <SelectContent className="max-h-[300px] rounded-lg border-border">
                        {estados.map((estado) => (
                          <SelectItem key={estado.sigla} value={estado.sigla} className="rounded-lg">
                            {estado.nome} ({estado.sigla})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label className="font-medium text-xs">Município *</Label>
                    <Popover open={openCity} onOpenChange={setOpenCity}>
                      <PopoverTrigger asChild>
                        <Button
                          variant="outline"
                          role="combobox"
                          aria-expanded={openCity}
                          className="h-10 w-full justify-between font-medium rounded-lg bg-background"
                          disabled={!formData.estado}
                        >
                          {formData.cidadeOrigem || "Buscar município..."}
                          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-[300px] p-0 rounded-lg border-border" align="start">
                        <Command className="rounded-lg">
                          <CommandInput placeholder="Digite o nome..." className="h-10" />
                          <CommandList>
                            {isLoadingMunicipios ? (
                              <div className="p-4 text-center text-sm text-muted-foreground">
                                Carregando municípios...
                              </div>
                            ) : (
                              <>
                                <CommandEmpty>Nenhum município encontrado.</CommandEmpty>
                                <CommandGroup className="max-h-[300px] overflow-y-auto">
                                  {municipiosIBGE.map((city) => (
                                    <CommandItem
                                      key={city}
                                      value={city}
                                      onSelect={() => {
                                        handleChange("cidadeOrigem", city)
                                        setOpenCity(false)
                                      }}
                                      className="rounded-lg"
                                    >
                                      <Check
                                        className={cn(
                                          "mr-2 h-4 w-4",
                                          formData.cidadeOrigem === city ? "opacity-100" : "opacity-0",
                                        )}
                                      />
                                      {city}
                                    </CommandItem>
                                  ))}
                                </CommandGroup>
                              </>
                            )}
                          </CommandList>
                        </Command>
                      </PopoverContent>

                    </Popover>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="leito" className="font-medium text-xs">Leito *</Label>
                    <Input
                      id="leito"
                      value={formData.leito}
                      onChange={(e) => handleChange("leito", e.target.value.toUpperCase())}
                      required
                      placeholder="Ex: ALA B ENF 01 LT 01"
                      className="h-10 rounded-lg font-medium"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="sus" className="font-medium text-xs">Cartão SUS</Label>
                    <Input
                      id="sus"
                      value={maskCNS(formData.sus)}
                      inputMode="numeric"
                      onChange={(e) => handleChange("sus", soDigitos(e.target.value).slice(0, 15))}
                      placeholder="000 0000 0000 0000"
                      className="h-10 rounded-lg font-medium"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="telefone" className="font-medium text-xs">Telefone</Label>
                    <Input
                      id="telefone"
                      value={formData.telefone}
                      onChange={(e) => handleChange("telefone", formatPhone(e.target.value))}
                      placeholder="(99) 99999-9999"
                      maxLength={15}
                      className="h-10 rounded-lg font-medium"
                    />
                  </div>
                </div>

              </div>
              </Secao>
              </div>


              <div id="nova-internacao-2">
              <Secao icon={ICONES.procedencia} titulo="Procedência e Destino">
              <div className="space-y-4">

                <div className="p-6 rounded-lg bg-accent/10 border border-border space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-background">
                        <Home className="h-4 w-4 text-foreground" />
                      </div>
                      <div>
                        <Label htmlFor="isResidencia" className="font-medium">Vem de Residência?</Label>
                        <p className="text-xs text-muted-foreground font-medium">Marque se o paciente não vem de outra unidade</p>
                      </div>
                    </div>
                    <Switch
                      id="isResidencia"
                      checked={isResidencia}
                      onCheckedChange={(checked) => {
                        setIsResidencia(checked)
                        if (checked) {
                          handleChange("procedencia", "RESIDÊNCIA")
                        } else {
                          handleChange("procedencia", "")
                        }
                      }}
                      className="data-[state=checked]:bg-primary"
                    />
                  </div>

                  {!isResidencia && (
                    <div className="space-y-2 animate-in slide-in-from-top-2 duration-300">
                      <Label className="font-medium text-xs">Unidade de procedência *</Label>
                      <div className="flex gap-2">
                        <Popover open={openProcedencia} onOpenChange={setOpenProcedencia}>
                          <PopoverTrigger asChild>
                            <Button
                              variant="outline"
                              role="combobox"
                              aria-expanded={openProcedencia}
                              className="h-10 w-full justify-between font-medium rounded-lg bg-background"
                            >
                              {formData.procedencia || "Selecione a unidade..."}
                              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-[400px] p-0 rounded-lg border-border" align="start">
                            <Command className="rounded-lg">
                              <CommandInput placeholder="Buscar unidade..." className="h-10" />
                              <CommandList>
                                <CommandEmpty>
                                  <div className="p-6 text-center">
                                    <p className="text-sm text-muted-foreground mb-4">Unidade não encontrada.</p>
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      onClick={() => setShowAddProcedencia(true)}
                                      className="gap-2 rounded-lg"
                                    >
                                      <Plus className="h-4 w-4" />
                                      Cadastrar Nova Unidade
                                    </Button>
                                  </div>
                                </CommandEmpty>
                                <CommandGroup className="p-2">
                                  {procedencias.map((proc) => (
                                    <CommandItem
                                      key={proc.id}
                                      value={proc.name}
                                      onSelect={() => {
                                        handleChange("procedencia", proc.name)
                                        setOpenProcedencia(false)
                                      }}
                                      className="rounded-lg"
                                    >
                                      <Check
                                        className={cn(
                                          "mr-2 h-4 w-4",
                                          formData.procedencia === proc.name ? "opacity-100" : "opacity-0",
                                        )}
                                      />
                                      {proc.name}
                                    </CommandItem>
                                  ))}
                                </CommandGroup>
                                <div className="p-2 border-t bg-muted/50">
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setShowAddProcedencia(true)}
                                    className="w-full gap-2 font-medium rounded-lg"
                                  >
                                    <Plus className="h-4 w-4" />
                                    Cadastrar Nova Unidade
                                  </Button>
                                </div>
                              </CommandList>
                            </Command>

                            {showAddProcedencia && (
                              <div className="p-4 border-t space-y-3 bg-background">
                                <Label htmlFor="newProcedencia" className="text-xs font-medium">Nome da unidade</Label>
                                <div className="flex gap-2">
                                  <Input
                                    id="newProcedencia"
                                    value={newProcedenciaName}
                                    onChange={(e) => setNewProcedenciaName(e.target.value.toUpperCase())}
                                    placeholder="Ex: HOSPITAL GERAL"
                                    className="h-10 rounded-lg"
                                    autoFocus
                                  />
                                  <Button
                                    type="button"
                                    onClick={handleAddProcedencia}
                                    disabled={!newProcedenciaName.trim()}
                                    aria-label="Salvar unidade"
                                    className="rounded-lg"
                                  >
                                    <Check className="h-4 w-4" />
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => {
                                      setShowAddProcedencia(false)
                                      setNewProcedenciaName("")
                                    }}
                                    aria-label="Cancelar"
                                    className="rounded-lg"
                                  >
                                    <X className="h-4 w-4" />
                                  </Button>
                                </div>
                              </div>
                            )}
                          </PopoverContent>
                        </Popover>
                      </div>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="destino" className="font-medium text-xs">Destino *</Label>
                    <Select value={formData.destino} onValueChange={(v) => handleChange("destino", v)} required>
                      <SelectTrigger className="h-10 rounded-lg font-medium">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-lg border-border">
                        {DESTINOS.map((destino) => (
                          <SelectItem key={destino} value={destino} className="rounded-lg">
                            {destino}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label className="font-medium text-xs">Médico responsável *</Label>
                    <Popover open={openDoctor} onOpenChange={setOpenDoctor}>
                      <PopoverTrigger asChild>
                        <Button
                          variant="outline"
                          role="combobox"
                          aria-expanded={openDoctor}
                          className="h-10 w-full justify-between font-medium rounded-lg bg-background text-foreground"
                        >
                          <div className="flex items-center gap-2">
                            <Stethoscope className="h-4 w-4" />
                            {formData.medico || "Selecione..."}
                          </div>
                          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-[300px] p-0 rounded-lg border-border" align="start">
                        <Command className="rounded-lg">
                          <CommandInput placeholder="Buscar médico..." className="h-10" />
                          <CommandList>
                            <CommandEmpty>Nenhum médico cadastrado.</CommandEmpty>
                            <CommandGroup className="p-2">
                              {doctorsList.map((doc) => (
                                <CommandItem
                                  key={doc.id}
                                  value={doc.name}
                                  onSelect={() => {
                                    handleChange("medico", doc.name)
                                    setOpenDoctor(false)
                                  }}
                                  className="rounded-lg"
                                >
                                  <Check
                                    className={cn("mr-2 h-4 w-4", formData.medico === doc.name ? "opacity-100" : "opacity-0")}
                                  />
                                  <div className="flex flex-col">
                                    <span className="font-medium">{doc.name}</span>
                                    {doc.specialty && <span className="text-xs text-muted-foreground">{doc.specialty}</span>}
                                  </div>
                                </CommandItem>
                              ))}
                            </CommandGroup>
                          </CommandList>
                        </Command>
                      </PopoverContent>
                    </Popover>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="recepcionista" className="font-medium text-xs">Recepcionista *</Label>
                    <Select value={formData.recepcionista} onValueChange={(v) => handleChange("recepcionista", v)} required>
                      <SelectTrigger className="h-10 rounded-lg font-medium">
                        <SelectValue placeholder="Selecione..." />
                      </SelectTrigger>
                      <SelectContent className="rounded-lg border-border">
                        {receptionistsList.filter((r) => r.name).map((r) => (
                          <SelectItem key={r.id} value={r.name} className="rounded-lg">
                            {r.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="procedimento" className="font-medium text-xs">Procedimento *</Label>
                    <Input
                      id="procedimento"
                      value={formData.procedimento}
                      onChange={(e) => handleChange("procedimento", e.target.value.toUpperCase())}
                      required
                      placeholder="Ex: CIRURGIA DE FÊMUR"
                      className="h-10 rounded-lg font-medium text-foreground"
                    />
                  </div>
                </div>
              </div>
              </Secao>
              </div>
            </div>
          </form>
        </div>

        <aside aria-label="Resumo do cadastro" className="shrink-0 lg:col-span-4 lg:min-h-0 flex flex-col gap-3 p-4 border-t lg:border-t-0 lg:border-l bg-muted/40">
          <div className="hidden lg:block min-h-0 flex-1 overflow-y-auto space-y-3">
            <h3 className="text-base font-semibold text-foreground">Resumo</h3>
            <dl className="space-y-2 text-sm">
                  <div><dt className="text-xs text-muted-foreground">Paciente</dt><dd className="font-medium text-foreground break-words">{formData.paciente || "-"}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Entrada</dt><dd className="font-medium text-foreground break-words">{`${formData.data} ${formData.horario}`.trim() || "-"}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Município</dt><dd className="font-medium text-foreground break-words">{formData.cidadeOrigem || "-"}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Leito</dt><dd className="font-medium text-foreground break-words">{formData.leito || "-"}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Procedência</dt><dd className="font-medium text-foreground break-words">{(isResidencia ? "RESIDÊNCIA" : formData.procedencia) || "-"}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Destino</dt><dd className="font-medium text-foreground break-words">{formData.destino || "-"}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Médico</dt><dd className="font-medium text-foreground break-words">{formData.medico || "-"}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Procedimento</dt><dd className="font-medium text-foreground break-words">{formData.procedimento || "-"}</dd></div>
                </dl>
          </div>
        <div className="flex flex-col-reverse sm:flex-row lg:flex-col-reverse gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setIsOpen(false)}
            disabled={isSubmitting}
            className="h-10 rounded-lg font-medium border-border hover:bg-background sm:flex-1 lg:flex-none"
          >
            Cancelar
          </Button>
          <Button
            form="add-patient-form"
            type="submit"
            className="h-10 rounded-lg bg-primary text-white font-medium sm:flex-[2] lg:flex-none"
            disabled={isSubmitting}
          >
            {isSubmitting ? (
              <div className="flex items-center gap-2">
                <div className="h-4 w-4 border-2 border-border border-t-border rounded-full animate-spin" />
                Salvando Internação...
              </div>
            ) : (
              "Confirmar e Salvar Protocolo"
            )}
          </Button>
        </div>
        </aside>
        </div>
      </DialogContent >
    </Dialog >
  )
}
