"use client"

import { useState, useRef, useEffect, useMemo } from "react"
import { createBrowserClient } from "@supabase/ssr"
import { differenceInYears, format, parseISO } from "date-fns"
import { 
  Save, 
  Calendar, 
  Phone, 
  CreditCard, 
  Activity, 
  AlertCircle, 
  Search,
  ChevronRight,
  Loader2,
  CheckCircle2,
  XCircle,
  Plus,
  Trash2,
  Stethoscope,
  PartyPopper,
  ArrowRight
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { 
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter
} from "@/components/ui/dialog"
import { FOCO, Secao } from "@/components/central-dashboards/ui"
import { Bloco, Etapas, Grade, ICONES } from "@/components/pagina"
import { cn } from "@/lib/utils"
import { SimNao } from "./sim-nao"
import { avisar, confirmar } from "@/lib/feedback"
import { BotaoOcupado } from "@/components/listagem"
import { useAuth } from "@/lib/auth-context"
import { chamarTriagem } from "@/lib/chamar-triagem"
import { searchMasterPatients, upsertMasterPatient } from "@/lib/patient-search"

const CHECKLIST_ITEMS = [
  { id: "lab", label: "Exames de Laboratório de Análises Clínicas" },
  { id: "rx", label: "Exames de imagem Radiografia" },
  { id: "risco", label: "Risco Cirúrgico" },
  { id: "tomografia", label: "Tomografia" },
  { id: "hemo", label: "Solicitação de Hemocomponentes" },
  { id: "opme", label: "OPME (Ambulatório)" },
  { id: "vacina", label: "Carteira de Vacinação" },
  { id: "resp", label: "Problemas Respiratórios" },
  { id: "diabetes", label: "Diabetes" },
  { id: "hipertensao", label: "Hipertensos" },
  { id: "medicamentos", label: "Uso de Medicamentos Contínuos" },
  { id: "alergias", label: "Possui Alergias?" },
  { id: "outros", label: "Outros" },
]

const ROTULO = "text-sm font-medium text-secondary-foreground"
const CAMPO = "h-10 bg-card"
const SELECT = cn("w-full h-10 rounded-md border border-input bg-card px-3 text-sm text-foreground cursor-pointer", FOCO)
const AREA = cn("w-full rounded-md border border-input bg-card p-3 text-sm resize-y", FOCO)

export default function FormularioTab() {
  const { user } = useAuth()
  const supabase = useMemo(() => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!), [])
  const dropdownRef = useRef<HTMLDivElement>(null)

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [searchResults, setSearchResults] = useState<any[]>([])
  const [showDropdown, setShowDropdown] = useState(false)
  const [doctorsList, setDoctorsList] = useState<any[]>([])
  const [showSuccessModal, setShowSuccessModal] = useState(false)

  const [erroMedicos, setErroMedicos] = useState(false)
  const [buscando, setBuscando] = useState(false)
  const [erros, setErros] = useState<Record<string, string>>({})

  const loadDoctors = async () => {
    setErroMedicos(false)
    try {
      const { data, error } = await supabase
        .from("doctors")
        .select("name")
        .order("name")
      if (error) throw error
      if (data) setDoctorsList(data)
    } catch (err) {
      console.error("Erro ao carregar médicos:", err)
      setErroMedicos(true)
    }
  }

  useEffect(() => {
    loadDoctors()
  }, [])

  const [formData, setFormData] = useState({
    patient_name: "",
    cpf: "",
    sus: "",
    contato: "",
    data_nascimento: "",
    tipagem_sanguinea: "",
    obs: "",
    faz_uso_anticoagulantes: false,
    faz_uso_anticoagulantes_desc: "",
    medico: "",
    nir_data: {
      procedencia: "",
      nome_contato: "",
      data_cirurgia: "",
      procedimento: "",
      cirurgiao: "",
      opme_nir: "",
      empresa: "",
      observacao_nir: ""
    }
  })

  // Novo estado para o checklist: cada item tem um array de entries { data, motivo }
  const [checklist, setChecklist] = useState<Record<string, { sim: boolean, entries: Array<{ motivo: string }> }>>(
    CHECKLIST_ITEMS.reduce((acc, item) => ({ 
      ...acc, 
      [item.id]: { sim: false, entries: [{ motivo: "" }] } 
    }), {})
  )

  const maskCPF = (v: string) => {
    v = v.replace(/\D/g, "")
    if (v.length > 11) v = v.substring(0, 11)
    return v.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4")
  }

  const cadastroEscolhido = useRef(false)
  const buscaAtual = useRef(0)

  const handleNameInput = async (val: string) => {
    // Nome redigitado: os documentos do cadastro anterior não valem mais
    const limpar = cadastroEscolhido.current
    cadastroEscolhido.current = false
    const busca = ++buscaAtual.current   // resposta atrasada de uma busca antiga é ignorada
    setFormData(prev => ({ ...prev, patient_name: val, ...(limpar ? { cpf: "", sus: "", data_nascimento: "", contato: "" } : {}) }))
    if (val.length < 3) {
      setSearchResults([])
      setShowDropdown(false)
      return
    }
    setShowDropdown(true)
    setBuscando(true)
    try {
      const results = await searchMasterPatients(val)
      if (busca === buscaAtual.current) setSearchResults(results)
    } catch (e) {
      if (busca === buscaAtual.current) setSearchResults([])
    } finally {
      if (busca === buscaAtual.current) setBuscando(false)
    }
  }

  const handleSelectPatient = (patient: any) => {
    cadastroEscolhido.current = true
    setFormData(prev => ({
      ...prev,
      patient_name: patient.full_name || patient.paciente || patient.patient_name,
      cpf: maskCPF(patient.cpf || ""),
      sus: patient.sus || "",
      data_nascimento: patient.data_nascimento || "",
      contato: patient.telefone || patient.contato || "",
    }))
    setShowDropdown(false)
    setErros({})
  }

  const handleAddEntry = (id: string) => {
    setChecklist(prev => ({
      ...prev,
      [id]: {
        ...prev[id],
        entries: [...prev[id].entries, { motivo: "" }]
      }
    }))
  }

  const handleRemoveEntry = async (id: string, index: number) => {
    if (checklist[id].entries[index]?.motivo.trim() && !(await confirmar("Remover este detalhe já preenchido?"))) return
    setChecklist(prev => {
      const newEntries = [...prev[id].entries]
      newEntries.splice(index, 1)
      if (newEntries.length === 0) newEntries.push({ motivo: "" })
      return {
        ...prev,
        [id]: { ...prev[id], entries: newEntries }
      }
    })
  }

  const handleEntryChange = (id: string, index: number, value: string) => {
    setChecklist(prev => {
      const newEntries = [...prev[id].entries]
      newEntries[index].motivo = value
      return {
        ...prev,
        [id]: { ...prev[id], entries: newEntries }
      }
    })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isSubmitting) return
    const faltando: Record<string, string> = {}
    if (!formData.patient_name.trim()) faltando.patient_name = "Informe o nome do paciente."
    if (!formData.cpf.trim()) faltando.cpf = "Informe o CPF."
    if (!formData.sus.trim()) faltando.sus = "Informe o CNS (cartão SUS)."
    if (!formData.data_nascimento) faltando.data_nascimento = "Informe a data de nascimento."
    setErros(faltando)
    if (Object.keys(faltando).length > 0) {
      avisar("Preencha os campos obrigatórios destacados na identificação.", "aviso")
      irPara(0)
      return
    }
    setIsSubmitting(true)
    try {
      const cleanCPF = formData.cpf.replace(/\D/g, "")
      
      const { data: pendentes, error: erroPendentes } = await supabase.from("surgery_triage")
        .select("created_at").eq("cpf", cleanCPF).eq("is_launched", false).order("created_at", { ascending: false }).limit(1)
      if (erroPendentes) throw new Error(erroPendentes.message)
      if (pendentes?.length && !(await confirmar(`Este paciente já tem uma ficha de ${format(new Date(pendentes[0].created_at), "dd/MM/yyyy")} aguardando lançamento. Salvar outra ficha?`))) return

      const { error } = await supabase.from("surgery_triage").insert([{
        patient_name: formData.patient_name.toUpperCase(),
        cpf: cleanCPF,
        sus: formData.sus,
        contato: formData.contato,
        data_nascimento: formData.data_nascimento || null,
        tipagem_sanguinea: formData.tipagem_sanguinea,
        checklist_data: {
          ...checklist,
          faz_uso_anticoagulantes: formData.faz_uso_anticoagulantes,
          faz_uso_anticoagulantes_desc: formData.faz_uso_anticoagulantes_desc
        },
        medico: formData.medico.toUpperCase(),
        nir_data: formData.nir_data,
        obs: formData.obs,
        recepcionista: user?.name || "SISTEMA",
        is_launched: false
      }])

      if (error) {
        console.error("Supabase Error:", error)
        throw new Error(error.message)
      }

      // Sincroniza com o cadastro central de pacientes
      await upsertMasterPatient({
        full_name: formData.patient_name.toUpperCase(),
        cpf: cleanCPF || undefined,
        sus: formData.sus || undefined,
        data_nascimento: formData.data_nascimento || undefined,
        telefone: formData.contato || undefined,
        origem_cadastro: 'triagem',
      })

      avisar("Triagem cadastrada com sucesso!", "sucesso")
      setShowSuccessModal(true)
      
      // Reset form
      setFormData({
        patient_name: "",
        cpf: "",
        sus: "",
        contato: "",
        data_nascimento: "",
        tipagem_sanguinea: "",
        obs: "",
        faz_uso_anticoagulantes: false,
        faz_uso_anticoagulantes_desc: "",
        medico: "",
        nir_data: {
          procedencia: "",
          nome_contato: "",
          data_cirurgia: "",
          procedimento: "",
          cirurgiao: "",
          opme_nir: "",
          empresa: "",
          observacao_nir: ""
        }
      })
      cadastroEscolhido.current = false
      setChecklist(CHECKLIST_ITEMS.reduce((acc, item) => ({ ...acc, [item.id]: { sim: false, entries: [{ motivo: "" }] } }), {}))
    } catch (err: any) {
      console.error(err)
      avisar(`Erro ao salvar: ${err.message || 'Verifique se a tabela foi criada no Supabase'}`, "erro")
    } finally {
      setIsSubmitting(false)
    }
  }

  // Só apresentação: resumo e etapas a partir do que já está no estado
  const identificado = !!(formData.patient_name && formData.cpf && formData.sus && formData.data_nascimento)
  const marcados = CHECKLIST_ITEMS.filter(i => checklist[i.id].sim)
  const etapaAtual = !identificado ? 0 : marcados.length === 0 ? 1 : 2
  const irPara = (i: number) => document.getElementById(["triagem-identificacao", "triagem-checklist", "triagem-observacoes"][i])?.scrollIntoView({ behavior: "smooth", block: "start" })
  const resumo = [
    ["CPF", formData.cpf],
    ["CNS", formData.sus],
    ["Idade", formData.data_nascimento ? `${differenceInYears(new Date(), parseISO(formData.data_nascimento))} anos` : ""],
    ["Tipagem", formData.tipagem_sanguinea],
    ["Médico", formData.medico],
  ]

  const erroDe = (campo: "patient_name" | "cpf" | "sus" | "data_nascimento") =>
    erros[campo] && !formData[campo].trim()
      ? <p id={`erro-${campo}`} role="alert" className="text-xs font-medium text-destructive">{erros[campo]}</p>
      : null
  const invalido = (campo: "patient_name" | "cpf" | "sus" | "data_nascimento") =>
    ({ "aria-invalid": !!erros[campo] && !formData[campo].trim(), "aria-describedby": erros[campo] ? `erro-${campo}` : undefined })

  return (
    <div>
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <Grade>
          <Bloco largura={8}>
        <div id="triagem-identificacao" className="scroll-mt-20">
        <Secao icon={ICONES.paciente} titulo="Identificação do paciente">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            <div className="sm:col-span-2 xl:col-span-3 relative space-y-1.5" ref={dropdownRef}>
              <Label className={ROTULO}>Nome completo *</Label>
              <div className="relative">
                <Search aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  required
                  autoComplete="off"
                  aria-label="Nome completo"
                  {...invalido("patient_name")}
                  placeholder="Buscar ou digitar o nome"
                  value={formData.patient_name}
                  onChange={e => handleNameInput(e.target.value)}
                  className={cn(CAMPO, "pl-9 uppercase placeholder:normal-case")}
                />
              </div>
              {erroDe("patient_name")}
              {showDropdown && (
                <div className="absolute z-20 mt-1 w-full max-h-72 overflow-y-auto rounded-lg border bg-popover shadow-md">
                  {buscando ? (
                    <p role="status" className="flex items-center gap-2 px-3 py-3 text-sm text-muted-foreground"><Loader2 aria-hidden className="h-4 w-4 animate-spin" /> Buscando pacientes...</p>
                  ) : searchResults.length === 0 ? (
                    <div className="flex items-center justify-between gap-3 px-3 py-2 text-sm text-muted-foreground">
                      <span>Nenhum cadastro encontrado. Continue digitando para cadastrar.</span>
                      <Button type="button" variant="ghost" size="sm" onClick={() => setShowDropdown(false)}>Fechar</Button>
                    </div>
                  ) : searchResults.map(p => (
                    <button key={p.id} type="button" onClick={() => handleSelectPatient(p)} className="w-full text-left px-3 py-2 hover:bg-muted transition-colors flex items-center justify-between gap-3 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
                      <div className="min-w-0">
                        <p className="font-medium text-sm text-foreground">{p.full_name || p.paciente || p.patient_name}</p>
                        <p className="text-xs text-muted-foreground tabular-nums">CPF: {maskCPF(p.cpf || "")} {p.municipio ? `• ${p.municipio}` : ''}</p>
                      </div>
                      <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label className={ROTULO}>CPF *</Label>
              <Input required aria-label="CPF" {...invalido("cpf")} placeholder="000.000.000-00" value={formData.cpf} onChange={e => setFormData(p => ({ ...p, cpf: maskCPF(e.target.value) }))} className={CAMPO} />
              {erroDe("cpf")}
            </div>
            <div className="space-y-1.5">
              <Label className={ROTULO}>CNS (SUS) *</Label>
              <Input required aria-label="CNS (SUS)" {...invalido("sus")} placeholder="000 0000 0000 0000" value={formData.sus} onChange={e => setFormData(p => ({ ...p, sus: e.target.value }))} className={CAMPO} />
              {erroDe("sus")}
            </div>
            <div className="space-y-1.5">
              <Label className={ROTULO}>Contato</Label>
              <Input placeholder="(00) 00000-0000" value={formData.contato} onChange={e => setFormData(p => ({ ...p, contato: e.target.value }))} className={CAMPO} />
            </div>
            <div className="space-y-1.5">
              <Label className={ROTULO}>Data de nascimento *</Label>
              <Input required aria-label="Data de nascimento" {...invalido("data_nascimento")} type="date" value={formData.data_nascimento} onChange={e => setFormData(p => ({ ...p, data_nascimento: e.target.value }))} className={CAMPO} />
              {erroDe("data_nascimento")}
            </div>
            <div className="space-y-1.5">
              <Label className={ROTULO}>Idade</Label>
              <div className="h-10 flex items-center rounded-md border bg-muted px-3 text-sm tabular-nums">
                {formData.data_nascimento
                  ? <span className="font-semibold text-foreground">{differenceInYears(new Date(), parseISO(formData.data_nascimento))} anos</span>
                  : <span className="text-muted-foreground">Aguardando data</span>}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className={ROTULO}>Tipagem sanguínea</Label>
              <select value={formData.tipagem_sanguinea} onChange={e => setFormData(p => ({ ...p, tipagem_sanguinea: e.target.value }))} className={SELECT}>
                <option value="">Selecione...</option>
                <option value="A+">A+</option>
                <option value="A-">A-</option>
                <option value="B+">B+</option>
                <option value="B-">B-</option>
                <option value="AB+">AB+</option>
                <option value="AB-">AB-</option>
                <option value="O+">O+</option>
                <option value="O-">O-</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label className={ROTULO}>Médico / cirurgião</Label>
              <select value={formData.medico} onChange={e => setFormData(p => ({ ...p, medico: e.target.value }))} className={SELECT}>
                <option value="">Selecione o médico...</option>
                {doctorsList.map((doc, idx) => (
                  <option key={idx} value={doc.name}>{doc.name}</option>
                ))}
              </select>
              {erroMedicos && (
                <p role="alert" className="flex flex-wrap items-center gap-2 text-xs font-medium text-destructive">
                  Não foi possível carregar os médicos.
                  <button type="button" onClick={loadDoctors} className={cn("rounded-sm underline", FOCO)}>Tentar de novo</button>
                </p>
              )}
            </div>
          </div>
        </Secao>
        </div>

          </Bloco>

          <Bloco largura={4} className="md:col-span-12 xl:col-span-4 max-xl:order-3">
        <div id="triagem-observacoes" className="scroll-mt-20">
        <Secao icon={ICONES.documento} titulo="Anticoagulantes e observações">
          <div className="space-y-3">
            <div className="rounded-lg border p-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <AlertCircle aria-hidden className={cn("h-4 w-4", formData.faz_uso_anticoagulantes ? "text-destructive" : "text-muted-foreground")} />
                  Faz uso de anticoagulantes?
                </p>
                <SimNao rotulo="Uso de anticoagulantes" sim={formData.faz_uso_anticoagulantes} onChange={v => setFormData(p => ({ ...p, faz_uso_anticoagulantes: v }))} />
              </div>

              {formData.faz_uso_anticoagulantes && (
                <div className="space-y-1.5">
                  <Label className={ROTULO}>Descrição do uso de anticoagulante</Label>
                  <Input
                    placeholder="Medicamento, dosagem..."
                    value={formData.faz_uso_anticoagulantes_desc}
                    onChange={e => setFormData(p => ({ ...p, faz_uso_anticoagulantes_desc: e.target.value.toUpperCase() }))}
                    className={CAMPO}
                  />
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label className={ROTULO}>Observações gerais</Label>
              <textarea
                value={formData.obs}
                onChange={e => setFormData(p => ({ ...p, obs: e.target.value }))}
                className={cn(AREA, "h-28")}
                placeholder="Notas adicionais"
              />
            </div>
          </div>
        </Secao>
        </div>
          </Bloco>

          <Bloco largura={8} className="max-xl:order-2">
        <div id="triagem-checklist" className="scroll-mt-20">
        <Secao icon={ICONES.formulario} titulo="Checklist pré-operatório" detalhe={`${marcados.length} de ${CHECKLIST_ITEMS.length} itens marcados como Sim`}>
          <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-3 items-start">
            {CHECKLIST_ITEMS.map((item) => (
              <div key={item.id} className="rounded-lg border p-3 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-foreground">{item.label}</p>
                  <SimNao rotulo={item.label} sim={checklist[item.id].sim} onChange={v => setChecklist(p => ({ ...p, [item.id]: { ...p[item.id], sim: v } }))} />
                </div>

                {(checklist[item.id].sim || checklist[item.id].entries.some(e => e.motivo)) && (
                <div className="space-y-2">
                  {checklist[item.id].entries.map((entry, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      {item.id === 'outros' ? (
                        <textarea
                          aria-label={`Motivo ou descrição: ${item.label}`}
                          value={entry.motivo}
                          onChange={e => handleEntryChange(item.id, idx, e.target.value)}
                          className={cn(AREA, "flex-1 min-w-0 h-10 py-2")}
                          placeholder="Descreva os motivos"
                        />
                      ) : (
                        <Input
                          aria-label={`Motivo ou descrição: ${item.label}`}
                          placeholder="Motivo / descrição"
                          value={entry.motivo}
                          onChange={e => handleEntryChange(item.id, idx, e.target.value)}
                          className={cn(CAMPO, "flex-1")}
                        />
                      )}
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        aria-label={`Remover detalhe de ${item.label}`}
                        title="Remover detalhe"
                        disabled={checklist[item.id].entries.length <= 1}
                        onClick={() => handleRemoveEntry(item.id, idx)}
                        className="size-10 text-destructive"
                      >
                        <Trash2 aria-hidden />
                      </Button>
                    </div>
                  ))}

                  <Button type="button" variant="ghost" size="sm" onClick={() => handleAddEntry(item.id)} className="text-muted-foreground">
                    <Plus aria-hidden /> Adicionar detalhe
                  </Button>
                </div>
                )}
              </div>
            ))}

          </div>
        </Secao>
        </div>

          </Bloco>

          <Bloco largura={4} className="max-xl:order-4 md:col-span-12 xl:col-span-4 xl:sticky xl:top-20 xl:max-h-[calc(100vh-6rem)] xl:overflow-y-auto">
            <Secao icon={ICONES.ver} titulo="Resumo da ficha" detalhe={formData.patient_name ? undefined : "Preencha o nome do paciente"}>
              <div className="space-y-4">
        <Etapas
          className="border-0 p-0"
          atual={etapaAtual}
          onSelecionar={irPara}
          itens={[
            { rotulo: "Identificação", icon: ICONES.paciente },
            { rotulo: "Checklist", icon: ICONES.formulario },
            { rotulo: "Observações", icon: ICONES.documento },
          ]}
        />
                {formData.patient_name && <p className="text-lg font-semibold uppercase leading-tight text-foreground break-words">{formData.patient_name}</p>}
                <dl className="grid grid-cols-2 gap-3">
                  {resumo.map(([rotulo, valor]) => (
                    <div key={rotulo} className="min-w-0">
                      <dt className="text-xs text-muted-foreground">{rotulo}</dt>
                      <dd className="text-sm font-medium text-foreground tabular-nums break-words">{valor || "—"}</dd>
                    </div>
                  ))}
                </dl>
                <div className="border-t pt-3">
                  <p className="mb-2 text-xs text-muted-foreground">Itens com Sim ({marcados.length})</p>
                  {marcados.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Nenhum item marcado.</p>
                  ) : (
                    <ul className="flex flex-wrap gap-1.5">
                      {marcados.map(i => <li key={i.id} className="rounded-full border bg-muted px-2.5 py-1 text-xs font-medium text-foreground">{i.label}</li>)}
                    </ul>
                  )}
                </div>
                {formData.faz_uso_anticoagulantes && (
                  <p className="flex items-center gap-2 text-sm font-semibold text-destructive"><ICONES.alerta aria-hidden className="h-4 w-4" />Usa anticoagulantes</p>
                )}
                <Button type="button" variant="outline" size="lg" className="w-full" disabled={!formData.patient_name.trim()} onClick={() => chamarTriagem(formData.patient_name)}>
                  <ICONES.triagem aria-hidden /> Chamar no painel
                </Button>
                <BotaoOcupado ocupado={isSubmitting} type="submit" size="lg" className="w-full">
                  <Save aria-hidden /> Salvar atendimento
                </BotaoOcupado>
              </div>
            </Secao>
          </Bloco>
        </Grade>
      </form>

      {/* Success Modal */}
      <Dialog open={showSuccessModal} onOpenChange={setShowSuccessModal}>
        <DialogContent className="sm:max-w-md bg-card">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-center sm:justify-start gap-2">
              <CheckCircle2 aria-hidden className="h-5 w-5 text-emerald-700" /> Registro concluído
            </DialogTitle>
            <DialogDescription>
              O atendimento de checklist cirúrgico foi registrado e salvo com sucesso.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setShowSuccessModal(false)}>Entendido</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
