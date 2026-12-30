"use client"

import { useState, useMemo, useRef, useEffect } from "react"
import { createBrowserClient } from "@supabase/ssr"
import { searchMasterPatients, type MasterPatient } from "@/lib/patient-search"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent } from "@/components/ui/card"
import { Search, Save, User, FileText, Printer, CheckCircle2, ChevronRight, Hash, X, Activity, Droplet, Clock, CalendarDays, Key, Users, ArrowLeft, Trash2, Check, Pencil } from "lucide-react"
import { differenceInYears, format, parseISO } from "date-fns"
import { useAuth } from "@/lib/auth-context"
import { generateAdmissaoHtml } from "@/components/print-admissao-template"

import { avisar, confirmar } from "@/lib/feedback"
import { BotaoOcupado, Listagem, useDestaque } from "@/components/listagem"
import { FOCO, Secao, campoSelect } from "@/components/central-dashboards/ui"
import { Bloco, Grade, ICONES, Selo } from "@/components/pagina"
import { cn } from "@/lib/utils"
import { FaixaStatus } from "./faixa"
function getSupabase() {
  return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!)
}

type YesNo = "nao" | "sim" | null

interface BooleanField {
  checked: YesNo
  details: string
  details2?: string 
  date?: string
}

const emptyField = (): BooleanField => ({ checked: null, details: "" })

const SELECT = cn("flex h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground mt-1 cursor-pointer", FOCO)

export default function AdmissaoEnfermagemTab() {
  const { patients, logos, isLoading } = useAuth()
  const [carregandoAdm, setCarregandoAdm] = useState(true)
  const [erroAdm, setErroAdm] = useState(false)
  const [recarga, setRecarga] = useState(0)
  const [abrindoId, setAbrindoId] = useState<string | null>(null)
  const [imprimindoId, setImprimindoId] = useState<string | null>(null)
  const [excluindoId, setExcluindoId] = useState<string | null>(null)
  const [alterado, setAlterado] = useState(false)
  const [salvo, setSalvo] = useState(false)
  const [destaque, destacar] = useDestaque()
  const [view, setView] = useState<"list" | "form">("list")
  const [admissions, setAdmissions] = useState<any[]>([])
  const [currentAdmissionId, setCurrentAdmissionId] = useState<string | null>(null)

  const [filterDate, setFilterDate] = useState<string>(
    format(new Date(), "yyyy-MM-dd")   // data local: toISOString vira o dia seguinte depois das 21h
  )
  const [filterStatus, setFilterStatus] = useState<"todos" | "lancado" | "nao_lancado">("nao_lancado")

  const [isSaving, setIsSaving] = useState(false)
  const [success, setSuccess] = useState(false)
  
  // To handle the load of nursing admissions to see what's launched
  useEffect(() => {
    const fetchAdmissions = async () => {
      setCarregandoAdm(true)
      setErroAdm(false)
      try {
        const supabase = getSupabase()
        const { data, error } = await supabase.from('nursing_admissions').select('id, patient_id, prontuario, patient_name, created_at')
        if (error) setErroAdm(true)
        if (data) setAdmissions(data)
      } catch {
        setErroAdm(true)
      } finally {
        setCarregandoAdm(false)
      }
    }
    fetchAdmissions()
  }, [view, recarga]) // reload when arriving at list 

  const [formData, setFormData] = useState({
    patient_id: null as number | null,
    patient_name: "",
    social_name: "",
    prontuario: "",
    sexo: "",
    data_nascimento: "",
    idade: "",
    diagnostico_medico: "",
    hora_admissao: "",
    peso: "",
    altura: "",
    jejum_status: "nao_se_aplica", 
    jejum_inicio: "",

    // Antecedentes Pessoais
    comorbidades: {
      hipertensao: emptyField(),
      diabetes: emptyField(),
      doenca_renal: emptyField(),
      dialitico: emptyField(),
      cardiopata: emptyField(),
      doenca_respiratoria: emptyField(),
      doenca_hepatica: emptyField(),
      convulsoes: emptyField(),
      cancer: emptyField(),
      cateterismo: emptyField(), 
      cirurgias: emptyField(), 
      alergias: emptyField(), 
      outras: emptyField(),
    },

    // Medicações de Uso Contínuo
    medicacoes_continuas: {
      anticoagulantes: emptyField(),
      outros: emptyField(),
    },

    // Histórico Familiar
    historico_familiar: {
      hipertensao: emptyField(),
      diabetes: emptyField(),
      cardiopatia: emptyField(),
      cancer: emptyField(),
      outras: emptyField(),
    },

    // Hábitos de Vida
    habitos_vida: {
      tabagista: emptyField(),
      etilista: emptyField(),
      drogas: emptyField(),
    },

    // Dispositivos
    dispositivos: {
      puncao_venosa: { checked: null, date: "", details: "", details2: "" } as BooleanField,
      sonda_vesical: emptyField(),
      sonda_gastrica: emptyField(),
      outros: emptyField(),
    },

    // Sinais Vitais / Exame Físico
    sinais_vitais: {
      pa: "",
      fc: "",
      fr: "",
      tax: "",
      gli: "",
      spo2: "",
    },

    // Exame Físico Detalhado
    exame_fisico: {
      cabeca_pescoco: { cabeca: "", cabeca_obs: "", acuid_visual: "", acuid_auditiva: "", nariz_boca: "", nariz_boca_obs: "", protese: "" },
      torax: { resp: "", o2_lmin: "", padrao: "", ausc_pulm: "", ra: "", ausc_card: "", outros: "" },
      abdome: { inspecao: "", ausculta: "", percussao: "", palpacao: "", hernia: "", obs: "" },
      geniturinario: { miccao: "", aspecto: "", lesoes: "", varizes: "", edema: "", perineo: "", emld: "", hemorroidas: "", obs: "" },
      mmss_mmii: { mmss_dor: "", mmss_edema: "", mmii_dor: "", mmii_edema: "", hematoma_local: "", varizes: "Não", avp_local: "", cvc_local: "", outros: "" },
      pele_anexos: { pele: "", cicatriz_local: "", coloracao: "", mucosas: "", hematoma_local: "", perfusao: "", obs: "" }
    },

    // Escalas
    escalas: {
       morse: { quedas: "0", diag_sec: "0", auxilio: "0", terapia: "0", marcha: "0", estado_mental: "0" },
       braden: { percepcao: "0", umidade: "0", atividade: "0", mobilidade: "0", nutricao: "0", friccao: "0" }
    },

    evolucao_enfermagem: ""
  })

  const filteredPatients = useMemo(() => {
    return patients.filter(p => {
      let dateMatch = true
      if (filterDate) {
        const formattedFilter = filterDate.split('-').reverse().join('/')
        dateMatch = p.data === formattedFilter
      }
      
      let statusMatch = true
      const isLancado = admissions.some(a => String(a.patient_id) === String(p.id) || (a.prontuario && a.prontuario === p.prontuario))
      if (filterStatus === "lancado") statusMatch = isLancado
      if (filterStatus === "nao_lancado") statusMatch = !isLancado
      
      return dateMatch && statusMatch
    }).sort((a, b) => {
      const timeA = a.horario || ""
      const timeB = b.horario || ""
      return timeA.localeCompare(timeB)
    })
  }, [patients, filterDate, filterStatus, admissions])

  useEffect(() => {
    if (formData.data_nascimento) {
      try {
        const age = differenceInYears(new Date(), parseISO(formData.data_nascimento))
        if (!isNaN(age)) {
          setFormData(prev => ({ ...prev, idade: age.toString() }))
        }
      } catch (e) {}
    }
  }, [formData.data_nascimento])

  const handleRegistrar = (p: any) => {
    let sexo = "Masculino"
    if (p.sexo) {
      sexo = p.sexo.toLowerCase().startsWith('m') ? "Masculino" : "Feminino"
    }
    
    // reset form but keep structure
    setFormData({
      patient_id: p.id,
      patient_name: p.paciente || "",
      social_name: "",
      prontuario: p.prontuario || "",
      sexo: sexo,
      data_nascimento: p.dataNascimento || p.data_nascimento || "",
      idade: p.idade || "",
      diagnostico_medico: "",
      hora_admissao: "",
      peso: "",
      altura: "",
      jejum_status: "nao_se_aplica",
      jejum_inicio: "",
      comorbidades: { hipertensao: emptyField(), diabetes: emptyField(), doenca_renal: emptyField(), dialitico: emptyField(), cardiopata: emptyField(), doenca_respiratoria: emptyField(), doenca_hepatica: emptyField(), convulsoes: emptyField(), cancer: emptyField(), cateterismo: emptyField(), cirurgias: emptyField(), alergias: emptyField(), outras: emptyField() },
      medicacoes_continuas: { anticoagulantes: emptyField(), outros: emptyField() },
      historico_familiar: { hipertensao: emptyField(), diabetes: emptyField(), cardiopatia: emptyField(), cancer: emptyField(), outras: emptyField() },
      habitos_vida: { tabagista: emptyField(), etilista: emptyField(), drogas: emptyField() },
      dispositivos: { puncao_venosa: { checked: null, date: "", details: "", details2: "" }, sonda_vesical: emptyField(), sonda_gastrica: emptyField(), outros: emptyField() },
      sinais_vitais: { pa: "", fc: "", fr: "", tax: "", gli: "", spo2: "" },
      exame_fisico: { cabeca_pescoco: { cabeca: "", cabeca_obs: "", acuid_visual: "", acuid_auditiva: "", nariz_boca: "", nariz_boca_obs: "", protese: "" }, torax: { resp: "", o2_lmin: "", padrao: "", ausc_pulm: "", ra: "", ausc_card: "", outros: "" }, abdome: { inspecao: "", ausculta: "", percussao: "", palpacao: "", hernia: "", obs: "" }, geniturinario: { miccao: "", aspecto: "", lesoes: "", varizes: "", edema: "", perineo: "", emld: "", hemorroidas: "", obs: "" }, mmss_mmii: { mmss_dor: "", mmss_edema: "", mmii_dor: "", mmii_edema: "", hematoma_local: "", varizes: "Não", avp_local: "", cvc_local: "", outros: "" }, pele_anexos: { pele: "", cicatriz_local: "", coloracao: "", mucosas: "", hematoma_local: "", perfusao: "", obs: "" } },
      escalas: { morse: { quedas: "0", diag_sec: "0", auxilio: "0", terapia: "0", marcha: "0", estado_mental: "0" }, braden: { percepcao: "0", umidade: "0", atividade: "0", mobilidade: "0", nutricao: "0", friccao: "0" } },
      evolucao_enfermagem: ""
    })
    setCurrentAdmissionId(null)
    setAlterado(false)
    setSalvo(false)
    setView("form")
  }

  const handleEditar = async (p: any, obj: any) => {
    if (abrindoId) return
    setAbrindoId(String(p.id))
    try {
    const supabase = getSupabase()
    const { data, error } = await supabase.from('nursing_admissions').select('*').eq('id', obj.id).single()
    if (error || !data) avisar("Não foi possível abrir a ficha. Tente novamente.", "erro")
    if (data) {
      let sexo = "Masculino"
      if (p.sexo) sexo = p.sexo.toLowerCase().startsWith('m') ? "Masculino" : "Feminino"
        
      setFormData({
        patient_id: data.patient_id || p.id,
        patient_name: data.patient_name || p.paciente || "",
        social_name: data.social_name || "",
        prontuario: data.prontuario || p.prontuario || "",
        sexo: data.sexo || sexo,
        data_nascimento: data.data_nascimento || p.dataNascimento || p.data_nascimento || "",
        idade: p.idade || "",
        diagnostico_medico: data.diagnostico_medico || "",
        hora_admissao: data.hora_admissao || "",
        peso: data.peso ? data.peso.toString() : "",
        altura: data.altura ? data.altura.toString() : "",
        jejum_status: data.jejum_status || "nao_se_aplica",
        jejum_inicio: data.jejum_inicio || "",
        comorbidades: data.comorbidades || { hipertensao: emptyField(), diabetes: emptyField(), doenca_renal: emptyField(), dialitico: emptyField(), cardiopata: emptyField(), doenca_respiratoria: emptyField(), doenca_hepatica: emptyField(), convulsoes: emptyField(), cancer: emptyField(), cateterismo: emptyField(), cirurgias: emptyField(), alergias: emptyField(), outras: emptyField() },
        medicacoes_continuas: data.medicacoes_continuas || { anticoagulantes: emptyField(), outros: emptyField() },
        historico_familiar: data.historico_familiar || { hipertensao: emptyField(), diabetes: emptyField(), cardiopatia: emptyField(), cancer: emptyField(), outras: emptyField() },
        habitos_vida: data.habitos_vida || { tabagista: emptyField(), etilista: emptyField(), drogas: emptyField() },
        dispositivos: data.dispositivos || { puncao_venosa: { checked: null, date: "", details: "", details2: "" }, sonda_vesical: emptyField(), sonda_gastrica: emptyField(), outros: emptyField() },
        sinais_vitais: data.sinais_vitais || { pa: "", fc: "", fr: "", tax: "", gli: "", spo2: "" },
        exame_fisico: data.exame_fisico || { cabeca_pescoco: { cabeca: "", cabeca_obs: "", acuid_visual: "", acuid_auditiva: "", nariz_boca: "", nariz_boca_obs: "", protese: "" }, torax: { resp: "", o2_lmin: "", padrao: "", ausc_pulm: "", ra: "", ausc_card: "", outros: "" }, abdome: { inspecao: "", ausculta: "", percussao: "", palpacao: "", hernia: "", obs: "" }, geniturinario: { miccao: "", aspecto: "", lesoes: "", varizes: "", edema: "", perineo: "", emld: "", hemorroidas: "", obs: "" }, mmss_mmii: { mmss_dor: "", mmss_edema: "", mmii_dor: "", mmii_edema: "", hematoma_local: "", varizes: "Não", avp_local: "", cvc_local: "", outros: "" }, pele_anexos: { pele: "", cicatriz_local: "", coloracao: "", mucosas: "", hematoma_local: "", perfusao: "", obs: "" } },
        escalas: data.escalas || { morse: { quedas: "0", diag_sec: "0", auxilio: "0", terapia: "0", marcha: "0", estado_mental: "0" }, braden: { percepcao: "0", umidade: "0", atividade: "0", mobilidade: "0", nutricao: "0", friccao: "0" } },
        evolucao_enfermagem: data.evolucao_enfermagem || ""
      })
      setCurrentAdmissionId(data.id)
      setAlterado(false)
      setSalvo(false)
      setView("form")
    }
    } catch {
      avisar("Não foi possível abrir a ficha. Verifique a conexão.", "erro")
    } finally {
      setAbrindoId(null)
    }
  }

  const handleImprimir = async (p: any, obj: any) => {
    const printWindow = window.open("", "_blank")
    if (!printWindow) {
      avisar("Por favor libere os pop-ups para imprimir a página.")
      return
    }
    
    // Fallback loading message
    printWindow.document.write("<html><body><h2>Gerando PDF, por favor aguarde...</h2></body></html>")

    setImprimindoId(String(obj.id))
    try {
      const supabase = getSupabase()
      const { data } = await supabase.from('nursing_admissions').select('*').eq('id', obj.id).single()
      if (data) {
        const htmlContent = generateAdmissaoHtml(data, logos)
        printWindow.document.open()
        printWindow.document.write(htmlContent)
        printWindow.document.close()
        setTimeout(() => printWindow.print(), 500)
      } else {
        printWindow.close()
        avisar("Não foi possível gerar o PDF desta ficha.", "erro")
      }
    } catch {
      printWindow.close()
      avisar("Não foi possível gerar o PDF. Verifique a conexão.", "erro")
    } finally {
      setImprimindoId(null)
    }
  }

  const handleExcluir = async (obj: any) => {
    if (!(await confirmar("Tem certeza que deseja excluir esta ficha de admissão? Esta ação não pode ser desfeita."))) {
      return
    }

    setExcluindoId(String(obj.id))
    try {
      const supabase = getSupabase()
      const { error } = await supabase.from('nursing_admissions').delete().eq('id', obj.id)
      if (error) throw error
      
      // Refresh the list
      const { data } = await supabase.from('nursing_admissions').select('id, patient_id, prontuario, patient_name, created_at')
      if (data) setAdmissions(data)
      
      avisar("Ficha excluída com sucesso!")
    } catch (err: any) {
      avisar("Erro ao excluir: " + err.message)
    } finally {
      setExcluindoId(null)
    }
  }

  const updateField = (category: keyof typeof formData, item: string, fieldType: keyof BooleanField, value: any) => {
    setFormData(prev => ({
      ...prev,
      [category]: {
        ...(prev[category] as any),
        [item]: {
          ...(prev[category] as any)[item],
          [fieldType]: value
        }
      }
    }))
  }

  const updateVital = (vital: string, value: string) => {
    setFormData(prev => ({
      ...prev,
      sinais_vitais: {
        ...prev.sinais_vitais,
        [vital]: value
      }
    }))
  }

  const updateExame = (section: keyof typeof formData.exame_fisico, field: string, value: string) => {
    setFormData(prev => ({
      ...prev,
      exame_fisico: {
        ...prev.exame_fisico,
        [section]: {
          ...prev.exame_fisico[section],
          [field]: value
        }
      }
    }))
  }

  const updateEscala = (escala: "morse" | "braden", field: string, value: string) => {
    setFormData(prev => {
      const newEscalas = {
        ...prev.escalas,
        [escala]: {
          ...prev.escalas[escala],
          [field]: value
        }
      }
      return { ...prev, escalas: newEscalas }
    })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isSaving) return
    setIsSaving(true)
    
    try {
      const supabase = getSupabase()
      
      const admissionData = {
        patient_id: formData.patient_id,
        patient_name: formData.patient_name,
        social_name: formData.social_name,
        prontuario: formData.prontuario,
        sexo: formData.sexo,
        data_nascimento: formData.data_nascimento || null,
        diagnostico_medico: formData.diagnostico_medico,
        hora_admissao: formData.hora_admissao || null,
        jejum_status: formData.jejum_status,
        jejum_inicio: formData.jejum_inicio || null,
        peso: formData.peso ? parseFloat(formData.peso) : null,
        altura: formData.altura ? parseFloat(formData.altura) : null,
        comorbidades: formData.comorbidades,
        medicacoes_continuas: formData.medicacoes_continuas,
        historico_familiar: formData.historico_familiar,
        habitos_vida: formData.habitos_vida,
        dispositivos: formData.dispositivos,
        sinais_vitais: formData.sinais_vitais,
        exame_fisico: formData.exame_fisico,
        escalas: formData.escalas,
        evolucao_enfermagem: formData.evolucao_enfermagem,
        created_by: "Sistema"
      }

      if (currentAdmissionId) {
        const { error } = await supabase.from('nursing_admissions').update(admissionData).eq('id', currentAdmissionId)
        if (error) throw error
      } else {
        const { error } = await supabase.from('nursing_admissions').insert([admissionData])
        if (error) throw error
      }
      
      setSuccess(true)
      setAlterado(false)
      setSalvo(true)
      avisar("Ficha de admissão salva com sucesso!", "sucesso")
      setTimeout(() => setSuccess(false), 3000)
    } catch (err: any) {
      avisar("Erro ao salvar: " + err.message)
    } finally {
      setIsSaving(false)
    }
  }

  const voltar = async () => {
    if (alterado && !(await confirmar({ titulo: "Sair sem salvar?", mensagem: "As alterações desta ficha serão descartadas.", confirmarTexto: "Descartar", perigo: true }))) return
    if (salvo) destacar(String(formData.patient_id))
    setView("list")
  }

  const handlePrint = async () => {
     // No op, used inside handleImprimir via the list now
  }

  // Helper renderer for modern UI table rows
  const renderRow = (
    title: string, 
    category: "comorbidades"|"medicacoes_continuas"|"historico_familiar"|"habitos_vida"|"dispositivos", 
    itemKey: string,
    detailsLabel: string = "Detalhes",
    extraFields?: boolean
  ) => {
    const data = (formData as any)[category][itemKey]
    
    return (
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-x-4 gap-y-2 px-4 sm:px-5 py-3 border-b last:border-b-0">
        <span className="text-sm font-medium text-foreground sm:flex-1 sm:min-w-40">{title}</span>

        <div role="radiogroup" aria-label={title} className="inline-flex self-start sm:self-auto shrink-0 rounded-lg bg-muted p-1">
          <label className={cn("h-9 px-3 rounded-md text-sm inline-flex items-center gap-1.5 cursor-pointer transition-colors duration-150 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring", data.checked === 'nao' ? "bg-card text-foreground font-semibold shadow-xs" : "text-muted-foreground font-medium hover:text-foreground")}>
            <input
              type="radio"
              name={`${category}_${itemKey}`}
              className="sr-only"
              checked={data.checked === 'nao'}
              onChange={() => updateField(category, itemKey, 'checked', 'nao')}
            />
            {data.checked === 'nao' && <X aria-hidden className="h-4 w-4" />}Não
          </label>
          <label className={cn("h-9 px-3 rounded-md text-sm inline-flex items-center gap-1.5 cursor-pointer transition-colors duration-150 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring", data.checked === 'sim' ? "bg-card text-foreground font-semibold shadow-xs" : "text-muted-foreground font-medium hover:text-foreground")}>
            <input
              type="radio"
              name={`${category}_${itemKey}`}
              className="sr-only"
              checked={data.checked === 'sim'}
              onChange={() => updateField(category, itemKey, 'checked', 'sim')}
            />
            {data.checked === 'sim' && <Check aria-hidden className="h-4 w-4" />}Sim
          </label>
        </div>

        <div className="min-w-0 sm:basis-64 sm:flex-[2]">
          {category === "dispositivos" && itemKey === "puncao_venosa" ? (
             <div className="flex flex-col sm:flex-row gap-3">
               <Input 
                 type="date" 
                 placeholder="Data:" 
                 aria-label={`${title} - Data`}
                 className="flex-1 bg-card"
                 value={data.date || ""}
                 onChange={(e) => updateField(category, itemKey, 'date', e.target.value)}
                 disabled={data.checked !== 'sim'}
               />
               <Input 
                 type="text" 
                 placeholder="Local:" 
                 aria-label={`${title} - Local`}
                 className="flex-1 bg-card"
                 value={data.details || ""}
                 onChange={(e) => updateField(category, itemKey, 'details', e.target.value)}
                 disabled={data.checked !== 'sim'}
               />
               <Input 
                 type="text" 
                 placeholder="Dispositivo:" 
                 aria-label={`${title} - Dispositivo`}
                 className="flex-1 bg-card"
                 value={data.details2 || ""}
                 onChange={(e) => updateField(category, itemKey, 'details2', e.target.value)}
                 disabled={data.checked !== 'sim'}
               />
             </div>
          ) : category === "dispositivos" ? (
             <div className="flex flex-col sm:flex-row gap-3">
               <Input 
                 type="date" 
                 placeholder="Data:" 
                 aria-label={`${title} - Data`}
                 className="sm:w-1/3 bg-card"
                 value={data.date || ""}
                 onChange={(e) => updateField(category, itemKey, 'date', e.target.value)}
                 disabled={data.checked !== 'sim'}
               />
               <Input 
                 type="text" 
                 placeholder="Observações:" 
                 aria-label={`${title} - Observações`}
                 className="flex-1 bg-card"
                 value={data.details || ""}
                 onChange={(e) => updateField(category, itemKey, 'details', e.target.value)}
                 disabled={data.checked !== 'sim'}
               />
             </div>
          ) : (
            <Input 
              type="text" 
              placeholder={detailsLabel} 
                 aria-label={`${title} - ${detailsLabel}`}
               className="w-full bg-card"
              value={data.details}
              onChange={(e) => updateField(category, itemKey, 'details', e.target.value)}
              disabled={data.checked !== 'sim'}
            />
          )}
        </div>
      </div>
    )
  }

  const fichaDe = (p: any) => admissions.find(a => String(a.patient_id) === String(p.id) || (a.prontuario && a.prontuario === p.prontuario))

  if (view === "list") {
    // Contagens da data filtrada, com os dados já carregados
    const dataFiltro = filterDate ? filterDate.split('-').reverse().join('/') : ""
    const doDia = patients.filter(p => !dataFiltro || p.data === dataFiltro)
    const lancadosDia = doDia.filter(p => admissions.some(a => String(a.patient_id) === String(p.id) || (a.prontuario && a.prontuario === p.prontuario))).length

    return (
      <div className="space-y-4">
        <Grade>
        <Bloco largura={4} className="md:col-span-12 xl:col-span-4 xl:order-2 xl:sticky xl:top-20">
          <Secao icon={ICONES.internacoes} titulo={filterDate ? "Internações na data" : "Internações"} detalhe="Toque em um número para filtrar">
            {!carregandoAdm && !erroAdm ? (
              <FaixaStatus
                rotulo="Filtrar por status"
                itens={[
                  { titulo: "Sem admissão", valor: doDia.length - lancadosDia, icon: ICONES.pendente, ativo: filterStatus === "nao_lancado", onClick: () => setFilterStatus("nao_lancado") },
                  { titulo: "Admissões lançadas", valor: lancadosDia, icon: ICONES.concluido, ativo: filterStatus === "lancado", onClick: () => setFilterStatus("lancado") },
                  { titulo: "Todas", valor: doDia.length, icon: ICONES.internacoes, ativo: filterStatus === "todos", onClick: () => setFilterStatus("todos") },
                ]}
              />
            ) : <p className="text-sm text-muted-foreground">{erroAdm ? "Contagens indisponíveis." : "Carregando..."}</p>}
          </Secao>
        </Bloco>
        <Bloco largura={8}>
        <Secao icon={ICONES.formulario} titulo="Pacientes internados" detalhe={`${filteredPatients.length} na lista`} acao={
          <div className="flex flex-wrap items-center gap-2">
             <label className="flex items-center gap-2 text-sm font-medium text-secondary-foreground">
               Data
               <Input
                 type="date"
                 className="w-40 rounded-full bg-muted border-transparent"
                 value={filterDate}
                 onChange={e => setFilterDate(e.target.value)}
               />
             </label>
             <label className="flex items-center gap-2 text-sm font-medium text-secondary-foreground">
               Status
               <select
                  className={cn(campoSelect, "rounded-full")}
                  value={filterStatus}
                  onChange={e => setFilterStatus(e.target.value as any)}
               >
                  <option value="todos">Todos os status</option>
                  <option value="nao_lancado">Não lançados</option>
                  <option value="lancado">Lançados</option>
               </select>
             </label>
          </div>
        }>
        <Listagem
          rotulo="Internações para admissão de enfermagem"
          className="-mx-5 -mb-5 rounded-none border-0 border-t"
          itens={erroAdm || carregandoAdm && admissions.length === 0 ? [] : filteredPatients}
          chave={(p) => String(p.id)}
          nome={(p) => p.paciente || "Paciente sem nome"}
          meta={(p) => `Pront. ${p.prontuario || "S/N"} • CPF: ${p.cpf || "S/N"} • SUS: ${p.sus || "S/N"}`}
          ordenarPorNome
          colunas={[{ id: "horario", titulo: "Horário", valor: (p) => p.horario, celula: (p) => <><span className="block font-semibold text-foreground">{p.horario || "--:--"}</span><span className="block text-xs text-muted-foreground">{p.data}</span></> }]}
          status={(p) => fichaDe(p) ? { rotulo: "Lançado", tom: "sucesso" } : { rotulo: "Não lançado", tom: "neutro" }}
          acoes={(p) => {
            const obj = fichaDe(p)
            if (!obj) return []
            return [
              { rotulo: "Editar", icon: Pencil, ocupado: abrindoId === String(p.id), desabilitado: !!abrindoId, onClick: () => handleEditar(p, obj) },
              { rotulo: "PDF", icon: Printer, ocupado: imprimindoId === String(obj.id), desabilitado: !!imprimindoId, onClick: () => handleImprimir(p, obj) },
              { rotulo: "Excluir", icon: Trash2, perigo: true, ocupado: excluindoId === String(obj.id), desabilitado: !!excluindoId, onClick: () => handleExcluir(obj) },
            ]
          }}
          acoesExtras={(p) => !fichaDe(p) && (
            <Button size="sm" className="h-9" onClick={() => handleRegistrar(p)}>
              <FileText aria-hidden /> Registrar admissão
            </Button>
          )}
          destaque={destaque}
          porPagina={15}
          chaveFiltro={`${filterDate}|${filterStatus}`}
          carregando={carregandoAdm || isLoading}
          erro={erroAdm}
          onTentarNovamente={() => setRecarga(n => n + 1)}
          vazio={{
            titulo: "Nenhuma internação encontrada para este filtro.",
            icon: ICONES.internacoes,
            filtros: [filterDate ? `Data: ${filterDate.split('-').reverse().join('/')}` : "", filterStatus === "lancado" ? "Lançados" : filterStatus === "nao_lancado" ? "Não lançados" : ""].filter(Boolean),
            acao: filterDate || filterStatus !== "todos" ? { rotulo: "Ver todas as internações", onClick: () => { setFilterDate(""); setFilterStatus("todos") } } : undefined,
          }}
        />
        </Secao>
        </Bloco>
        </Grade>
      </div>
    )
  }

  if (view === "form") {
    const soma = (o: Record<string, string>) => Object.values(o).reduce((t, v) => t + parseInt(v), 0)
    const comorbidadesSim = Object.entries({
      hipertensao: "Hipertensão", diabetes: "Diabetes", doenca_renal: "Doença renal", dialitico: "Dialítico", cardiopata: "Cardiopata",
      doenca_respiratoria: "Respiratória crônica", doenca_hepatica: "Hepática crônica", convulsoes: "Convulsões", cancer: "Câncer",
      cateterismo: "Cateterismo prévio", cirurgias: "Cirurgias anteriores", alergias: "Alergias", outras: "Outras",
    }).filter(([k]) => (formData.comorbidades as any)?.[k]?.checked === 'sim')
    const vitais = Object.entries(formData.sinais_vitais).filter(([, v]) => v)
    const secoes = [
      { id: "adm-identificacao", rotulo: "Identificação", icon: ICONES.paciente },
      { id: "adm-antecedentes", rotulo: "Antecedentes", icon: ICONES.historico },
      { id: "adm-dispositivos", rotulo: "Dispositivos", icon: Key },
      { id: "adm-exame", rotulo: "Exame físico", icon: ICONES.atividade },
      { id: "adm-escalas", rotulo: "Escalas", icon: ICONES.grafico },
      { id: "adm-evolucao", rotulo: "Evolução", icon: ICONES.documento },
    ]

    return (
      <div className="space-y-4" onChange={() => setAlterado(true)}>
        
        {/* Form Header with Back Button */}
        <div className="sticky top-20 z-20 flex flex-wrap items-center gap-3 rounded-3xl border border-border/60 bg-card p-3">
          <Button variant="outline" size="icon" className="rounded-full" aria-label="Voltar para a lista" onClick={voltar}>
            <ArrowLeft aria-hidden />
          </Button>
          <Selo icon={ICONES.paciente} className="hidden sm:grid" />
          <div className="min-w-0 flex-1 basis-40">
            <p className="text-xs text-muted-foreground">{currentAdmissionId ? "Editar admissão de enfermagem" : "Nova admissão de enfermagem"}</p>
            <h2 className="text-base font-semibold text-foreground line-clamp-1">{formData.patient_name || "Paciente sem nome"}</h2>
          </div>
          <BotaoOcupado ocupado={isSaving} onClick={handleSubmit} disabled={success || !formData.patient_name} className="rounded-full">
            {success ? <CheckCircle2 aria-hidden /> : <Save aria-hidden />}
            {success ? "Salvo" : "Salvar"}
          </BotaoOcupado>
            <nav aria-label="Seções da ficha" className="flex w-full gap-2 overflow-x-auto no-scrollbar p-0.5">
              {secoes.map(({ id, rotulo, icon: Icon }) => (
                <button key={id} type="button" onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" })} className={cn("flex h-9 shrink-0 items-center gap-2 rounded-full bg-muted px-4 text-xs font-medium text-foreground hover:bg-brand-soft", FOCO)}>
                  <Icon aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground" />{rotulo}
                </button>
              ))}
            </nav>
        </div>

      <Grade>
        <Bloco largura={8}>
        {/* Identificação Card */}
        <span id="adm-identificacao" className="block scroll-mt-52 !my-0" />
        <Card className="rounded-3xl shadow-none border-border/60 overflow-hidden gap-0 py-0">
          <div className="px-4 sm:px-5 py-3 border-b">
               <h3 className="flex items-center gap-2 text-base font-semibold text-foreground"><User aria-hidden className="h-8 w-8 shrink-0 rounded-lg bg-brand-soft p-2 text-brand-strong" />Identificação do Paciente</h3>
               <p className="text-xs text-muted-foreground">Dados cadastrais gerais</p>
          </div>
          <CardContent className="p-4 sm:p-5">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-2 col-span-1 md:col-span-2">
                <label className="text-sm font-medium text-secondary-foreground">Nome Completo</label>
                <Input aria-label="Nome Completo" aria-invalid={!formData.patient_name} value={formData.patient_name} onChange={e => setFormData({...formData, patient_name: e.target.value.toUpperCase()})} className="h-10 bg-card" />
                {!formData.patient_name && <p role="alert" className="text-xs font-medium text-destructive">Informe o nome para poder salvar a ficha.</p>}
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-secondary-foreground">Prontuário</label>
                <div className="relative">
                  <Hash className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input value={formData.prontuario} onChange={e => setFormData({...formData, prontuario: e.target.value})} className="pl-9 h-10 bg-card" />
                </div>
              </div>
              <div className="space-y-2 col-span-1 md:col-span-2">
                <label className="text-sm font-medium text-secondary-foreground">Nome Social</label>
                <Input value={formData.social_name} onChange={e => setFormData({...formData, social_name: e.target.value.toUpperCase()})} className="h-10 bg-card" />
              </div>
               <div className="space-y-2">
                <label className="text-sm font-medium text-secondary-foreground">Sexo</label>
                <Input value={formData.sexo} onChange={e => setFormData({...formData, sexo: e.target.value.toUpperCase()})} className="h-10 bg-card" />
              </div>
               <div className="space-y-2">
                <label className="text-sm font-medium text-secondary-foreground">Data Nascimento</label>
                 <div className="relative">
                  <CalendarDays className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input type="date" value={formData.data_nascimento} onChange={e => setFormData({...formData, data_nascimento: e.target.value})} className="pl-9 h-10 bg-card" />
                </div>
              </div>
               <div className="space-y-2">
                <label className="text-sm font-medium text-secondary-foreground">Idade Automática</label>
                <Input value={formData.idade ? `${formData.idade} anos` : ""} readOnly placeholder="--" className="h-10 bg-muted cursor-not-allowed" />
              </div>
               <div className="space-y-2">
                <label className="text-sm font-medium text-secondary-foreground">Hora da Admissão</label>
                <div className="relative">
                  <Clock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input type="time" value={formData.hora_admissao} onChange={e => setFormData({...formData, hora_admissao: e.target.value})} className="pl-9 h-10 bg-card" />
                </div>
              </div>
            </div>

            <div className="mt-4 pt-4 border-t grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="space-y-2 col-span-1 md:col-span-2">
                <label className="text-sm font-medium text-secondary-foreground">Diagnóstico Médico</label>
                <Input value={formData.diagnostico_medico} onChange={e => setFormData({...formData, diagnostico_medico: e.target.value.toUpperCase()})} placeholder="Motivo da internação" className="h-10 bg-card" />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-secondary-foreground">Peso Estimado</label>
                <div className="relative">
                  <Input type="number" step="0.1" placeholder="Ex: 75.5" value={formData.peso} onChange={e => setFormData({...formData, peso: e.target.value})} className="h-10 bg-card pr-10" />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">Kg</span>
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-secondary-foreground">Altura</label>
                <div className="relative">
                  <Input type="number" step="0.01" placeholder="Ex: 1.75" value={formData.altura} onChange={e => setFormData({...formData, altura: e.target.value})} className="h-10 bg-card pr-10" />
                   <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">M</span>
                </div>
              </div>
            </div>

            <div className="mt-4 pt-4 border-t">
               <label className="text-sm font-medium text-secondary-foreground block mb-2">Estado de Jejum</label>
               <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                 <label className="flex items-center gap-2 cursor-pointer">
                    <input type="radio" value="sim" className={cn("h-4 w-4 accent-foreground", FOCO)} checked={formData.jejum_status === 'sim'} onChange={e => setFormData({...formData, jejum_status: e.target.value})} />
                    <span className="text-sm text-foreground">Sim, a partir das:</span>
                  </label>
                  <Input type="time" className="w-32 h-10 bg-card" value={formData.jejum_inicio} onChange={e => setFormData({...formData, jejum_inicio: e.target.value})} disabled={formData.jejum_status !== 'sim'} />
                  <span className="text-xs text-muted-foreground mr-4">horas</span>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="radio" value="nao" className={cn("h-4 w-4 accent-foreground", FOCO)} checked={formData.jejum_status === 'nao'} onChange={e => setFormData({...formData, jejum_status: e.target.value})} />
                    <span className="text-sm text-foreground">Alimentado (Não)</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="radio" value="nao_se_aplica" className={cn("h-4 w-4 accent-foreground", FOCO)} checked={formData.jejum_status === 'nao_se_aplica'} onChange={e => setFormData({...formData, jejum_status: e.target.value})} />
                    <span className="text-sm text-foreground">Não se aplica</span>
                  </label>
               </div>
            </div>
          </CardContent>
        </Card>
        </Bloco>

        <Bloco largura={4} className="md:col-span-12 xl:col-span-4 max-xl:order-last">
          <Card className="rounded-3xl shadow-none border-border/60 gap-4 p-4">
            <div className="flex items-center gap-3">
              <Selo icon={ICONES.formulario} />
              <h3 className="text-base font-semibold text-foreground">Resumo da admissão</h3>
            </div>
            <FaixaStatus
              rotulo="Escalas"
              itens={[
                { titulo: "Morse (pts)", valor: soma(formData.escalas.morse) },
                { titulo: "Braden (pts)", valor: soma(formData.escalas.braden) },
              ]}
            />
            <dl className="grid grid-cols-2 gap-3 border-t pt-3">
              {[
                ["Prontuário", formData.prontuario],
                ["Idade", formData.idade ? `${formData.idade} anos` : ""],
                ["Jejum", formData.jejum_status === 'sim' ? `Sim ${formData.jejum_inicio}` : formData.jejum_status === 'nao' ? "Alimentado" : "Não se aplica"],
                ["Admissão", formData.hora_admissao],
              ].map(([rotulo, valor]) => (
                <div key={rotulo} className="min-w-0">
                  <dt className="text-xs text-muted-foreground">{rotulo}</dt>
                  <dd className="text-sm font-medium text-foreground tabular-nums break-words">{valor || "—"}</dd>
                </div>
              ))}
            </dl>
            <div className="border-t pt-3">
              <p className="mb-2 text-xs text-muted-foreground">Comorbidades marcadas ({comorbidadesSim.length})</p>
              {comorbidadesSim.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma marcada.</p> : (
                <ul className="flex flex-wrap gap-1.5">
                  {comorbidadesSim.map(([k, nome]) => <li key={k} className="rounded-full border bg-muted px-2.5 py-1 text-xs font-medium text-foreground">{nome}</li>)}
                </ul>
              )}
            </div>
            {vitais.length > 0 && (
              <ul className="grid grid-cols-3 gap-2 border-t pt-3">
                {vitais.map(([k, v]) => <li key={k} className="rounded-lg bg-muted p-2 text-center"><span className="block text-xs text-muted-foreground">{k === "spo2" ? "SPO2" : k.toUpperCase()}</span><span className="block text-sm font-semibold text-foreground tabular-nums break-words">{v}</span></li>)}
              </ul>
            )}
            <div className="flex flex-col gap-2 border-t pt-3">
              <BotaoOcupado ocupado={isSaving} onClick={handleSubmit} disabled={success || !formData.patient_name} size="lg">
                {success ? <CheckCircle2 aria-hidden /> : <Save aria-hidden />}
                {success ? "Salvo com sucesso!" : currentAdmissionId ? "Salvar alterações" : "Registrar admissão"}
              </BotaoOcupado>
              <BotaoOcupado
                ocupado={!!imprimindoId}
                textoOcupado="Gerando PDF..."
                onClick={() => handleImprimir({ id: formData.patient_id, prontuario: formData.prontuario }, { id: currentAdmissionId })}
                disabled={!currentAdmissionId}
                variant="outline"
              >
                <Printer aria-hidden /> Imprimir / PDF
              </BotaoOcupado>
              <Button onClick={voltar} variant="ghost">Cancelar</Button>
            </div>
          </Card>
        </Bloco>

        <Bloco largura={7} className="xl:col-span-7">
        {/* Antecedentes Pessoais (Comorbidades) */}
        <span id="adm-antecedentes" className="block scroll-mt-52 !my-0" />
        <Card className="rounded-3xl shadow-none border-border/60 overflow-hidden gap-0 py-0">
          <div className="px-4 sm:px-5 py-3 border-b">
               <h3 className="flex items-center gap-2 text-base font-semibold text-foreground"><Activity aria-hidden className="h-8 w-8 shrink-0 rounded-lg bg-brand-soft p-2 text-brand-strong" />Antecedentes Pessoais</h3>
               <p className="text-xs text-muted-foreground">Comorbidades e histórico de saúde</p>
          </div>
          <div className="flex flex-col">
            {renderRow("Hipertensão", "comorbidades", "hipertensao", "Medicação em uso")}
            {renderRow("Diabetes", "comorbidades", "diabetes", "Medicação em uso")}
            {renderRow("Doença renal", "comorbidades", "doenca_renal", "Medicação em uso")}
            {renderRow("Dialítico", "comorbidades", "dialitico", "Onde / Desde quando?")}
            {renderRow("Cardiopata", "comorbidades", "cardiopata", "Medicação em uso")}
            {renderRow("Respiratória crônica", "comorbidades", "doenca_respiratoria", "Qual doença/remédios?")}
            {renderRow("Hepática crônica", "comorbidades", "doenca_hepatica", "Qual doença/remédios?")}
            {renderRow("Convulsões", "comorbidades", "convulsoes", "Controladas? Medicação")}
            {renderRow("Câncer", "comorbidades", "cancer", "Tipo / Tratamento")}
            {renderRow("Cateterismo prévio", "comorbidades", "cateterismo", "Há quanto tempo?")}
            {renderRow("Cirurgias anteriores", "comorbidades", "cirurgias", "Quais cirurgias?")}
            {renderRow("Alergias", "comorbidades", "alergias", "Alergia ao quê?")}
            {renderRow("Outras comorbidades", "comorbidades", "outras", "Quais outras?")}
          </div>
        </Card>
        </Bloco>

        <Bloco largura={5} className="xl:col-span-5">

        {/* Medicações Uso Continuo */}
        <Card className="rounded-3xl shadow-none border-border/60 overflow-hidden gap-0 py-0">
          <div className="px-4 sm:px-5 py-3 border-b">
               <h3 className="flex items-center gap-2 text-base font-semibold text-foreground"><Droplet aria-hidden className="h-8 w-8 shrink-0 rounded-lg bg-brand-soft p-2 text-brand-strong" />Uso Contínuo</h3>
               <p className="text-xs text-muted-foreground">Medicações regulares</p>
          </div>
          <div className="flex flex-col">
            {renderRow("Anticoagulantes", "medicacoes_continuas", "anticoagulantes", "Qual anticoagulante?")}
            {renderRow("Outras medicações", "medicacoes_continuas", "outros", "Listar outras...")}
          </div>
        </Card>

        {/* Historico Familiar e Habitos */}
        <div className="grid grid-cols-1 gap-4 items-start">
           <Card className="rounded-3xl shadow-none border-border/60 overflow-hidden gap-0 py-0">
              <div className="px-4 sm:px-5 py-3 border-b">
               <h3 className="flex items-center gap-2 text-base font-semibold text-foreground"><Users aria-hidden className="h-8 w-8 shrink-0 rounded-lg bg-brand-soft p-2 text-brand-strong" />Histórico Familiar</h3>
               <p className="text-xs text-muted-foreground">Genética</p>
          </div>
              <div className="flex flex-col">
                {renderRow("Hipertensão", "historico_familiar", "hipertensao", "Quem (Grau)?")}
                {renderRow("Diabetes", "historico_familiar", "diabetes", "Quem (Grau)?")}
                {renderRow("Cardiopatia", "historico_familiar", "cardiopatia", "Quem (Grau)?")}
                {renderRow("Câncer", "historico_familiar", "cancer", "Quem (Grau)?")}
              </div>
           </Card>

           <Card className="rounded-3xl shadow-none border-border/60 overflow-hidden gap-0 py-0">
              <div className="px-4 sm:px-5 py-3 border-b">
               <h3 className="flex items-center gap-2 text-base font-semibold text-foreground"><Activity aria-hidden className="h-8 w-8 shrink-0 rounded-lg bg-brand-soft p-2 text-brand-strong" />Hábitos de Vida</h3>
               <p className="text-xs text-muted-foreground">Riscos</p>
          </div>
              <div className="flex flex-col">
                {renderRow("Tabagista", "habitos_vida", "tabagista", "Quanto tempo / quant?")}
                {renderRow("Etilista", "habitos_vida", "etilista", "Frequência?")}
                {renderRow("Drogas", "habitos_vida", "drogas", "Quais?")}
              </div>
           </Card>
        </div>

        {/* Dispositivos */}
        </Bloco>

        <Bloco largura={12}>
        <span id="adm-dispositivos" className="block scroll-mt-52 !my-0" />
        <Card className="rounded-3xl shadow-none border-border/60 overflow-hidden gap-0 py-0">
          <div className="px-4 sm:px-5 py-3 border-b">
               <h3 className="flex items-center gap-2 text-base font-semibold text-foreground"><Key aria-hidden className="h-8 w-8 shrink-0 rounded-lg bg-brand-soft p-2 text-brand-strong" />Dispositivos</h3>
               <p className="text-xs text-muted-foreground">Acessos e sondas (Ao admitir)</p>
          </div>
          <div className="flex flex-col">
            {renderRow("Punção venosa", "dispositivos", "puncao_venosa", "", true)}
            {renderRow("Sonda vesical", "dispositivos", "sonda_vesical", "Observações gerais")}
            {renderRow("Sonda gástrica", "dispositivos", "sonda_gastrica", "Observações gerais")}
            {renderRow("Outros", "dispositivos", "outros", "Detalhes")}
          </div>
        </Card>

        {/* Sinais Vitais Card (Fixed at bottom or floating) */}
        <span id="adm-exame" className="block scroll-mt-52 !my-0" />
        <Card className="rounded-3xl shadow-none border-border/60 overflow-hidden gap-0 py-0">
          <div className="px-4 sm:px-5 py-3 border-b">
               <h3 className="flex items-center gap-2 text-base font-semibold text-foreground"><Activity aria-hidden className="h-8 w-8 shrink-0 rounded-lg bg-brand-soft p-2 text-brand-strong" />Exame Físico / Sinais Vitais</h3>
               <p className="text-xs text-muted-foreground">Aferidos na admissão</p>
          </div>
          <CardContent className="p-4 sm:p-5">
             <div className="grid grid-cols-2 sm:grid-cols-3 2xl:grid-cols-6 gap-3">
               <div className="space-y-2 text-center">
                 <label className="text-sm font-medium text-secondary-foreground">PA</label>
                 <Input aria-label="PA" value={formData.sinais_vitais.pa} onChange={e => updateVital("pa", e.target.value)} placeholder="120/80" className="mt-1 h-11 bg-card text-center text-base font-semibold tabular-nums" />
               </div>
               <div className="space-y-2 text-center">
                 <label className="text-sm font-medium text-secondary-foreground">FC</label>
                 <Input aria-label="FC" value={formData.sinais_vitais.fc} onChange={e => updateVital("fc", e.target.value)} placeholder="75" className="mt-1 h-11 bg-card text-center text-base font-semibold tabular-nums" />
               </div>
               <div className="space-y-2 text-center">
                 <label className="text-sm font-medium text-secondary-foreground">FR</label>
                 <Input aria-label="FR" value={formData.sinais_vitais.fr} onChange={e => updateVital("fr", e.target.value)} placeholder="16" className="mt-1 h-11 bg-card text-center text-base font-semibold tabular-nums" />
               </div>
               <div className="space-y-2 text-center">
                 <label className="text-sm font-medium text-secondary-foreground">TAX</label>
                 <Input aria-label="TAX" value={formData.sinais_vitais.tax} onChange={e => updateVital("tax", e.target.value)} placeholder="36.5" className="mt-1 h-11 bg-card text-center text-base font-semibold tabular-nums" />
               </div>
               <div className="space-y-2 text-center">
                 <label className="text-sm font-medium text-secondary-foreground">GLI</label>
                 <Input aria-label="GLI" value={formData.sinais_vitais.gli} onChange={e => updateVital("gli", e.target.value)} placeholder="99" className="mt-1 h-11 bg-card text-center text-base font-semibold tabular-nums" />
               </div>
               <div className="space-y-2 text-center">
                 <label className="text-sm font-medium text-secondary-foreground">SPO2</label>
                 <Input aria-label="SPO2" value={formData.sinais_vitais.spo2} onChange={e => updateVital("spo2", e.target.value)} placeholder="98%" className="mt-1 h-11 bg-card text-center text-base font-semibold tabular-nums" />
               </div>
             </div>
          </CardContent>
        </Card>

        {/* Exame Físico Detalhado */}
        <Card className="rounded-3xl shadow-none border-border/60 overflow-hidden gap-0 py-0">
          <div className="px-4 sm:px-5 py-3 border-b">
               <h3 className="flex items-center gap-2 text-base font-semibold text-foreground"><Activity aria-hidden className="h-8 w-8 shrink-0 rounded-lg bg-brand-soft p-2 text-brand-strong" />Exame Físico Específico</h3>
               <p className="text-xs text-muted-foreground">Avaliação por sistemas</p>
          </div>
          <CardContent className="p-4 sm:p-5 space-y-6">
            {/* Cabeça e Pescoço */}
            <div className="space-y-4">
              <h4 className="text-sm font-semibold text-foreground border-b pb-2">Cabeça e Pescoço</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                 <div>
                   <Label className="text-sm text-secondary-foreground">Cabeça</Label>
                   <select className={SELECT} value={formData.exame_fisico.cabeca_pescoco.cabeca} onChange={e => updateExame("cabeca_pescoco", "cabeca", e.target.value)}>
                     <option value="">Selecione...</option>
                     <option value="Inalterada">Inalterada</option>
                     <option value="Alterada">Alterações (Descrever)</option>
                   </select>
                   {formData.exame_fisico.cabeca_pescoco.cabeca === "Alterada" && (
                     <Input className="mt-2" placeholder="Quais alterações?" value={formData.exame_fisico.cabeca_pescoco.cabeca_obs} onChange={e => updateExame("cabeca_pescoco", "cabeca_obs", e.target.value)} />
                   )}
                 </div>
                 <div>
                   <Label className="text-sm text-secondary-foreground">Acuidade Visual</Label>
                   <select className={SELECT} value={formData.exame_fisico.cabeca_pescoco.acuid_visual} onChange={e => updateExame("cabeca_pescoco", "acuid_visual", e.target.value)}>
                     <option value="">Selecione...</option>
                     <option value="Preservada">Preservada</option>
                     <option value="Diminuída">Diminuída</option>
                   </select>
                 </div>
                 <div>
                   <Label className="text-sm text-secondary-foreground">Acuidade Auditiva</Label>
                   <select className={SELECT} value={formData.exame_fisico.cabeca_pescoco.acuid_auditiva} onChange={e => updateExame("cabeca_pescoco", "acuid_auditiva", e.target.value)}>
                     <option value="">Selecione...</option>
                     <option value="Preservada">Preservada</option>
                     <option value="Diminuída">Diminuída</option>
                   </select>
                 </div>
                 <div>
                   <Label className="text-sm text-secondary-foreground">Nariz e Boca</Label>
                   <select className={SELECT} value={formData.exame_fisico.cabeca_pescoco.nariz_boca} onChange={e => updateExame("cabeca_pescoco", "nariz_boca", e.target.value)}>
                     <option value="">Selecione...</option>
                     <option value="Inalterado">Inalterado</option>
                     <option value="Alterações">Alterações</option>
                   </select>
                   {formData.exame_fisico.cabeca_pescoco.nariz_boca === "Alterações" && (
                     <Input className="mt-2" placeholder="Quais alterações?" value={formData.exame_fisico.cabeca_pescoco.nariz_boca_obs} onChange={e => updateExame("cabeca_pescoco", "nariz_boca_obs", e.target.value)} />
                   )}
                 </div>
                 <div>
                   <Label className="text-sm text-secondary-foreground">Prótese Dentária</Label>
                   <select className={SELECT} value={formData.exame_fisico.cabeca_pescoco.protese} onChange={e => updateExame("cabeca_pescoco", "protese", e.target.value)}>
                     <option value="">Selecione...</option>
                     <option value="Sim">Sim</option>
                     <option value="Não">Não</option>
                   </select>
                 </div>
              </div>
            </div>

            {/* Tórax */}
            <div className="space-y-4">
              <h4 className="text-sm font-semibold text-foreground border-b pb-2">Tórax</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                 <div>
                   <Label className="text-sm text-secondary-foreground">Respiratório (Suporte)</Label>
                   <select className={SELECT} value={formData.exame_fisico.torax.resp} onChange={e => updateExame("torax", "resp", e.target.value)}>
                     <option value="">Selecione...</option>
                     <option value="Ar ambiente">Ar ambiente</option>
                     <option value="CNO2">Cateter Nasal O2</option>
                     <option value="Macronebulização">Macronebulização</option>
                     <option value="TQT">TQT</option>
                   </select>
                   {formData.exame_fisico.torax.resp === "CNO2" && (
                     <Input className="mt-2" placeholder="Quantos L/min?" value={formData.exame_fisico.torax.o2_lmin} onChange={e => updateExame("torax", "o2_lmin", e.target.value)} />
                   )}
                 </div>
                 <div>
                   <Label className="text-sm text-secondary-foreground">Padrão Respiratório</Label>
                   <select className={SELECT} value={formData.exame_fisico.torax.padrao} onChange={e => updateExame("torax", "padrao", e.target.value)}>
                     <option value="">Selecione...</option>
                     <option value="Eupneico">Eupneico</option>
                     <option value="Taquipneico">Taquipneico</option>
                     <option value="Bradipneico">Bradipneico</option>
                     <option value="Dispneico">Dispneico</option>
                   </select>
                 </div>
                 <div>
                   <Label className="text-sm text-secondary-foreground">Ausculta Pulmonar</Label>
                   <select className={SELECT} value={formData.exame_fisico.torax.ausc_pulm} onChange={e => updateExame("torax", "ausc_pulm", e.target.value)}>
                     <option value="">Selecione...</option>
                     <option value="MV+">MV+</option>
                     <option value="MV diminuídos">MV diminuídos</option>
                     <option value="Sem RA">Sem RA</option>
                     <option value="Com RA">Com RA</option>
                   </select>
                   {formData.exame_fisico.torax.ausc_pulm === "Com RA" && (
                     <div className="mt-2 flex gap-4">
                       <label className="flex items-center gap-1 text-sm"><input type="radio" name="ra_tipo" value="Roncos" onChange={e => updateExame("torax", "ra", e.target.value)} checked={formData.exame_fisico.torax.ra === "Roncos"}/> Roncos</label>
                       <label className="flex items-center gap-1 text-sm"><input type="radio" name="ra_tipo" value="Sibilos" onChange={e => updateExame("torax", "ra", e.target.value)} checked={formData.exame_fisico.torax.ra === "Sibilos"}/> Sibilos</label>
                       <label className="flex items-center gap-1 text-sm"><input type="radio" name="ra_tipo" value="Estertores" onChange={e => updateExame("torax", "ra", e.target.value)} checked={formData.exame_fisico.torax.ra === "Estertores"}/> Estertores</label>
                     </div>
                   )}
                 </div>
                 <div>
                   <Label className="text-sm text-secondary-foreground">Ausculta Cardíaca</Label>
                   <select className={SELECT} value={formData.exame_fisico.torax.ausc_card} onChange={e => updateExame("torax", "ausc_card", e.target.value)}>
                     <option value="">Selecione...</option>
                     <option value="BRNF 2T">BRNF 2T</option>
                     <option value="Sem sopro">Sem sopro</option>
                     <option value="Com sopro">Com sopro</option>
                   </select>
                 </div>
                 <div className="md:col-span-2">
                   <Label className="text-sm text-secondary-foreground">Outros relacionados ao Tórax</Label>
                   <Input className="mt-1" value={formData.exame_fisico.torax.outros} onChange={e => updateExame("torax", "outros", e.target.value)} />
                 </div>
              </div>
            </div>

            {/* Abdome, Aparelho Geniturinario, MMSS/MMII, Pele */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <h4 className="text-sm font-semibold text-foreground border-b pb-2">Abdome</h4>
                 <div>
                   <Label className="text-sm text-secondary-foreground">Inspeção</Label>
                   <select className={SELECT} value={formData.exame_fisico.abdome.inspecao} onChange={e => updateExame("abdome", "inspecao", e.target.value)}>
                     <option value="">Selecione...</option>
                     <option value="Plano">Plano</option><option value="Escavado">Escavado</option><option value="Globoso">Globoso</option><option value="Distendido">Distendido</option>
                   </select>
                 </div>
                 <div>
                   <Label className="text-sm text-secondary-foreground">Ausculta</Label>
                   <select className={SELECT} value={formData.exame_fisico.abdome.ausculta} onChange={e => updateExame("abdome", "ausculta", e.target.value)}>
                     <option value="">Selecione...</option>
                     <option value="RHA+">RHA+</option><option value="RHA diminuídos">RHA diminuídos</option><option value="Ausência">Ausência de sons</option>
                   </select>
                 </div>
                 <div>
                   <Label className="text-sm text-secondary-foreground">Palpação</Label>
                   <select className={SELECT} value={formData.exame_fisico.abdome.palpacao} onChange={e => updateExame("abdome", "palpacao", e.target.value)}>
                     <option value="">Selecione...</option>
                     <option value="Flácido">Flácido</option><option value="Indolor">Indolor</option><option value="Doloroso">Doloroso a palpação</option>
                   </select>
                 </div>
              </div>

              <div className="space-y-4">
                <h4 className="text-sm font-semibold text-foreground border-b pb-2">Aparelho Geniturinário</h4>
                 <div>
                   <Label className="text-sm text-secondary-foreground">Micção</Label>
                   <select className={SELECT} value={formData.exame_fisico.geniturinario.miccao} onChange={e => updateExame("geniturinario", "miccao", e.target.value)}>
                     <option value="">Selecione...</option>
                     <option value="Espontânea">Espontânea</option><option value="Disúria">Disúria</option><option value="Polaciúria">Polaciúria</option><option value="Perda">Perda Urinária</option><option value="SVD">SVD</option>
                   </select>
                 </div>
                 <div>
                   <Label className="text-sm text-secondary-foreground">Aspecto da Urina</Label>
                   <select className={SELECT} value={formData.exame_fisico.geniturinario.aspecto} onChange={e => updateExame("geniturinario", "aspecto", e.target.value)}>
                     <option value="">Selecione...</option>
                     <option value="Inalterado">Inalterado</option><option value="Hematúria">Hematúria</option><option value="Piúria">Piúria</option>
                   </select>
                 </div>
                 <div>
                   <Label className="text-sm text-secondary-foreground">Períneo / Lesões</Label>
                   <Input className="mt-1" placeholder="Varizes vulvares, edema, íntegro, hemorroidas..." value={formData.exame_fisico.geniturinario.obs} onChange={e => updateExame("geniturinario", "obs", e.target.value)} />
                 </div>
              </div>
            </div>

             <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <h4 className="text-sm font-semibold text-foreground border-b pb-2">Membros (MMSS e MMII)</h4>
                 <div className="grid grid-cols-2 gap-2">
                   <div>
                     <Label className="text-sm text-secondary-foreground">MMSS (Dor)</Label>
                     <select className={SELECT} value={formData.exame_fisico.mmss_mmii.mmss_dor} onChange={e => updateExame("mmss_mmii", "mmss_dor", e.target.value)}>
                       <option value="">Selecione...</option>
                       <option value="Não">Não</option><option value="Sim">Sim</option>
                     </select>
                   </div>
                   <div>
                     <Label className="text-sm text-secondary-foreground">MMSS (Edema)</Label>
                     <Input className="mt-1" placeholder="Ex: 2/4+" value={formData.exame_fisico.mmss_mmii.mmss_edema} onChange={e => updateExame("mmss_mmii", "mmss_edema", e.target.value)} />
                   </div>
                 </div>
                 <div className="grid grid-cols-2 gap-2">
                   <div>
                     <Label className="text-sm text-secondary-foreground">MMII (Dor)</Label>
                     <select className={SELECT} value={formData.exame_fisico.mmss_mmii.mmii_dor} onChange={e => updateExame("mmss_mmii", "mmii_dor", e.target.value)}>
                       <option value="">Selecione...</option>
                       <option value="Não">Não</option><option value="Sim">Sim</option>
                     </select>
                   </div>
                   <div>
                     <Label className="text-sm text-secondary-foreground">MMII (Edema)</Label>
                     <Input className="mt-1" placeholder="Ex: 2/4+" value={formData.exame_fisico.mmss_mmii.mmii_edema} onChange={e => updateExame("mmss_mmii", "mmii_edema", e.target.value)} />
                   </div>
                 </div>
                 <div>
                   <Label className="text-sm text-secondary-foreground">Acessos</Label>
                   <Input className="mt-1 mb-2" placeholder="Local do AVP" value={formData.exame_fisico.mmss_mmii.avp_local} onChange={e => updateExame("mmss_mmii", "avp_local", e.target.value)} />
                   <Input className="mt-1" placeholder="Local do CVC" value={formData.exame_fisico.mmss_mmii.cvc_local} onChange={e => updateExame("mmss_mmii", "cvc_local", e.target.value)} />
                 </div>
              </div>

              <div className="space-y-4">
                <h4 className="text-sm font-semibold text-foreground border-b pb-2">Pele e Anexos</h4>
                 <div>
                   <Label className="text-sm text-secondary-foreground">Pele</Label>
                   <select className={SELECT} value={formData.exame_fisico.pele_anexos.pele} onChange={e => updateExame("pele_anexos", "pele", e.target.value)}>
                     <option value="">Selecione...</option>
                     <option value="Íntegra">Íntegra</option><option value="Cicatriz">Cicatriz (Detalhar)</option><option value="Lesão">Lesão</option>
                   </select>
                   {formData.exame_fisico.pele_anexos.pele !== "Íntegra" && formData.exame_fisico.pele_anexos.pele !== "" && (
                     <Input className="mt-2" placeholder="Localização..." value={formData.exame_fisico.pele_anexos.cicatriz_local} onChange={e => updateExame("pele_anexos", "cicatriz_local", e.target.value)} />
                   )}
                 </div>
                 <div>
                   <Label className="text-sm text-secondary-foreground">Coloração / Mucosas</Label>
                   <select className={SELECT} value={formData.exame_fisico.pele_anexos.coloracao} onChange={e => updateExame("pele_anexos", "coloracao", e.target.value)}>
                     <option value="">Selecione (Coloração)...</option>
                     <option value="Normocorado">Normocorado</option><option value="Palidez">Palidez</option><option value="Icterícia">Icterícia</option><option value="Cianose">Cianose</option>
                   </select>
                   <select className={SELECT} value={formData.exame_fisico.pele_anexos.mucosas} onChange={e => updateExame("pele_anexos", "mucosas", e.target.value)}>
                     <option value="">Selecione (Mucosas)...</option>
                     <option value="Normocoradas">Normocoradas</option><option value="Hipocoradas">Hipocoradas</option>
                   </select>
                 </div>
                 <div>
                   <Label className="text-sm text-secondary-foreground">Perfusão Periférica</Label>
                   <select className={SELECT} value={formData.exame_fisico.pele_anexos.perfusao} onChange={e => updateExame("pele_anexos", "perfusao", e.target.value)}>
                     <option value="">Selecione...</option>
                     <option value="Boa">Boa</option><option value="Regular">Regular</option><option value="Ruim">Ruim</option>
                   </select>
                 </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Escalas & Evolução */}
        <span id="adm-escalas" className="block scroll-mt-52 !my-0" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
           <Card className="rounded-3xl shadow-none border-border/60 overflow-hidden gap-0 py-0">
              <div className="px-4 sm:px-5 py-3 border-b">
               <h3 className="flex items-center gap-2 text-base font-semibold text-foreground">Escala de Morse Fall</h3>
               <p className="text-xs text-muted-foreground">Risco de Quedas</p>
          </div>
              <CardContent className="p-4 sm:p-5 space-y-4">
                 <div>
                   <Label className="text-sm text-secondary-foreground">Histórico de Quedas</Label>
                   <select className={SELECT} value={formData.escalas.morse.quedas} onChange={e => updateEscala("morse", "quedas", e.target.value)}>
                     <option value="0">Não (0)</option><option value="20">Sim (20)</option>
                   </select>
                 </div>
                 <div>
                   <Label className="text-sm text-secondary-foreground">Diagnóstico Secundário</Label>
                   <select className={SELECT} value={formData.escalas.morse.diag_sec} onChange={e => updateEscala("morse", "diag_sec", e.target.value)}>
                     <option value="0">Não (0)</option><option value="15">Sim (15)</option>
                   </select>
                 </div>
                 <div>
                   <Label className="text-sm text-secondary-foreground">Auxílio na Deambulação</Label>
                   <select className={SELECT} value={formData.escalas.morse.auxilio} onChange={e => updateEscala("morse", "auxilio", e.target.value)}>
                     <option value="0">Nenhum/Acamado/Auxiliado (0)</option><option value="15">Muletas/Bengala/Andador (15)</option><option value="30">Mobiliário/Parede (30)</option>
                   </select>
                 </div>
                 <div>
                   <Label className="text-sm text-secondary-foreground">Terapia Endovenosa (Sinalizado/Heparinizado)</Label>
                   <select className={SELECT} value={formData.escalas.morse.terapia} onChange={e => updateEscala("morse", "terapia", e.target.value)}>
                     <option value="0">Não (0)</option><option value="20">Sim (20)</option>
                   </select>
                 </div>
                 <div>
                   <Label className="text-sm text-secondary-foreground">Marcha</Label>
                   <select className={SELECT} value={formData.escalas.morse.marcha} onChange={e => updateEscala("morse", "marcha", e.target.value)}>
                     <option value="0">Normal/Sem Deambulação/Cadeira de Rodas (0)</option><option value="15">Fraca (15)</option><option value="20">Comprometida/Cambaleante (20)</option>
                   </select>
                 </div>
                 <div>
                   <Label className="text-sm text-secondary-foreground">Estado Mental</Label>
                   <select className={SELECT} value={formData.escalas.morse.estado_mental} onChange={e => updateEscala("morse", "estado_mental", e.target.value)}>
                     <option value="0">Orientado (0)</option><option value="15">Superestima capacidade/ Esquece limitações (15)</option>
                   </select>
                 </div>
                 
                 <div className="flex justify-between items-center rounded-lg bg-muted p-3">
                   <span className="font-semibold text-sm text-foreground">Total:</span>
                   <span className="font-semibold text-lg text-foreground tabular-nums">
                     {parseInt(formData.escalas.morse.quedas) + parseInt(formData.escalas.morse.diag_sec) + parseInt(formData.escalas.morse.auxilio) + parseInt(formData.escalas.morse.terapia) + parseInt(formData.escalas.morse.marcha) + parseInt(formData.escalas.morse.estado_mental)} pts
                   </span>
                 </div>
              </CardContent>
           </Card>

           <div className="flex flex-col gap-4">
             <Card className="rounded-3xl shadow-none border-border/60 overflow-hidden gap-0 py-0">
                <div className="px-4 sm:px-5 py-3 border-b">
               <h3 className="flex items-center gap-2 text-base font-semibold text-foreground">Escala de Braden</h3>
               <p className="text-xs text-muted-foreground">Risco de Lesão</p>
          </div>
                <CardContent className="p-4 sm:p-5 space-y-4">
                   <div className="grid grid-cols-2 gap-4">
                     <div>
                       <Label className="text-xs text-secondary-foreground">Percepção</Label>
                       <select className={SELECT} value={formData.escalas.braden.percepcao} onChange={e => updateEscala("braden", "percepcao", e.target.value)}>
                         <option value="0">Sel...</option><option value="1">1. Limitado</option><option value="2">2. Muito lim</option><option value="3">3. Leve lim</option><option value="4">4. Sem limitação</option>
                       </select>
                     </div>
                     <div>
                       <Label className="text-xs text-secondary-foreground">Umidade</Label>
                       <select className={SELECT} value={formData.escalas.braden.umidade} onChange={e => updateEscala("braden", "umidade", e.target.value)}>
                         <option value="0">Sel...</option><option value="1">1. Comp molhado</option><option value="2">2. Muito molhado</option><option value="3">3. Ocasional</option><option value="4">4. Raramente</option>
                       </select>
                     </div>
                     <div>
                       <Label className="text-xs text-secondary-foreground">Atividade</Label>
                       <select className={SELECT} value={formData.escalas.braden.atividade} onChange={e => updateEscala("braden", "atividade", e.target.value)}>
                         <option value="0">Sel...</option><option value="1">1. Acamado</option><option value="2">2. Cadeira</option><option value="3">3. Anda ocas</option><option value="4">4. Anda freq</option>
                       </select>
                     </div>
                     <div>
                       <Label className="text-xs text-secondary-foreground">Mobilidade</Label>
                       <select className={SELECT} value={formData.escalas.braden.mobilidade} onChange={e => updateEscala("braden", "mobilidade", e.target.value)}>
                         <option value="0">Sel...</option><option value="1">1. Tot Imóvel</option><option value="2">2. Bast lim</option><option value="3">3. Leve lim</option><option value="4">4. Sem limites</option>
                       </select>
                     </div>
                     <div>
                       <Label className="text-xs text-secondary-foreground">Nutrição</Label>
                       <select className={SELECT} value={formData.escalas.braden.nutricao} onChange={e => updateEscala("braden", "nutricao", e.target.value)}>
                         <option value="0">Sel...</option><option value="1">1. Muito pobre</option><option value="2">2. Inadequada</option><option value="3">3. Adequada</option><option value="4">4. Excelente</option>
                       </select>
                     </div>
                     <div>
                       <Label className="text-xs text-secondary-foreground">Fricção</Label>
                       <select className={SELECT} value={formData.escalas.braden.friccao} onChange={e => updateEscala("braden", "friccao", e.target.value)}>
                         <option value="0">Sel...</option><option value="1">1. Problema</option><option value="2">2. Potencial</option><option value="3">3. Nenhum prob</option>
                       </select>
                     </div>
                   </div>

                   <div className="flex justify-between items-center rounded-lg bg-muted p-3">
                     <span className="font-semibold text-sm text-foreground">Total:</span>
                     <span className="font-semibold text-lg text-foreground tabular-nums">
                       {parseInt(formData.escalas.braden.percepcao) + parseInt(formData.escalas.braden.umidade) + parseInt(formData.escalas.braden.atividade) + parseInt(formData.escalas.braden.mobilidade) + parseInt(formData.escalas.braden.nutricao) + parseInt(formData.escalas.braden.friccao)} pts
                     </span>
                   </div>
                </CardContent>
             </Card>
           </div>
        </div>

        <span id="adm-evolucao" className="block scroll-mt-52 !my-0" />
        <Card className="rounded-3xl shadow-none border-border/60 overflow-hidden gap-0 py-0">
          <div className="px-4 sm:px-5 py-3 border-b">
               <h3 className="flex items-center gap-2 text-base font-semibold text-foreground"><FileText aria-hidden className="h-8 w-8 shrink-0 rounded-lg bg-brand-soft p-2 text-brand-strong" />Evolução de Enfermagem</h3>
               <p className="text-xs text-muted-foreground">Resumo descritivo da admissão</p>
          </div>
          <CardContent className="p-4 sm:p-5">
             <textarea
               aria-label="Evolução de enfermagem"
               className={cn("w-full min-h-[240px] resize-y rounded-md border border-input bg-card p-3 text-sm", FOCO)}
               placeholder="Escreva a evolução livremente aqui..."
               value={formData.evolucao_enfermagem}
               onChange={e => setFormData({...formData, evolucao_enfermagem: e.target.value})}
             />

          </CardContent>
        </Card>
        </Bloco>

      </Grade>
    </div>
    )
  }
}
