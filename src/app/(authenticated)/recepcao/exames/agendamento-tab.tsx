"use client"

import { Cartao, LISTA_NO_CARTAO } from "./blocos"
import { useState, useEffect, useMemo, useRef, memo } from "react"
import { maskCNS, soDigitos } from "@/lib/mascaras"
import { createBrowserClient } from "@supabase/ssr"
import { createPortal } from "react-dom"
import {
  CalendarDays, Search, User, Users, CreditCard, Trash2, Plus, FileText, Settings2, PlusCircle,
  CheckCircle2, AlertCircle, Loader2, ChevronRight, Printer, Activity, MapPin, Check
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { format, parseISO, addMonths, subMonths, subDays, addDays, startOfMonth, endOfMonth, eachDayOfInterval, isSameMonth, isToday } from "date-fns"
import { ptBR } from "date-fns/locale"
import { cn } from "@/lib/utils"
import { FOCO, Secao } from "@/components/central-dashboards/ui"
import { Bloco, CabecalhoPagina, Etapas, Grade, ICONES, PainelLateral } from "@/components/pagina"
import { searchMasterPatients, upsertMasterPatient } from "@/lib/patient-search"
import { ExamManagerModal } from "@/components/exam-manager-modal"
import { useAuth } from "@/lib/auth-context"


import { avisar, confirmar } from "@/lib/feedback"
import { chavePessoa, mesmoPaciente, horarioPadrao } from "@/lib/regras-exames"
import { Listagem, BotaoOcupado, useDestaque } from "@/components/listagem"
import { Skeleton } from "@/components/ui/skeleton"
import { ListaBusca } from "@/components/lista-busca"
import { carregarMunicipios } from "@/components/recolhimento-dados"
import { estados } from "@/lib/brazil-cities"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
const CAMPO = "h-10 bg-card border-input rounded-lg text-sm text-foreground"
const ROTULO = "text-sm font-medium text-secondary-foreground"
const BOTAO_ICONE = cn("h-10 w-10 shrink-0 grid place-items-center rounded-full border border-input bg-card hover:bg-muted disabled:opacity-60 transition-colors duration-150", FOCO)
const FALLBACK_PROCEDURES = ["RAIO X", "TOMOGRAFIA", "ULTRASSONOGRAFIA", "MAMOGRAFIA", "ELETROCARDIOGRAMA"]
const FALLBACK_TYPES: Record<string, string[]> = {
  "TOMOGRAFIA": ["SEM CONTRASTE", "COM CONTRASTE", "ANGIOTOMOGRAFIA"],
  "RAIO X": ["TÓRAX", "ABDOMEN", "BRAÇO", "PERNA", "COLUNA"],
  "ULTRASSONOGRAFIA": ["ABDOMEN TOTAL", "ARTICULAÇÃO", "MAMAS", "TIREOIDE"],
}

const SearchableAdder = memo(function SearchableAdder({ label, placeholder, value, onSelect, onAddNew, options, canAdd }: any) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState("")
  const [pos, setPos] = useState<{ left: number; width: number; top?: number; bottom?: number; max: number } | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const listaRef = useRef<HTMLDivElement>(null)

  const filtered = options.filter((o: string) => o.toLowerCase().includes(search.toLowerCase()))

  const abrir = () => {
    const r = containerRef.current?.getBoundingClientRect()
    if (!r) return
    const abaixo = window.innerHeight - r.bottom - 12
    const acima = r.top - 12
    const paraCima = abaixo < 280 && acima > abaixo
    const max = Math.max(200, Math.min(380, paraCima ? acima : abaixo))
    setPos({ left: r.left, width: Math.max(r.width, 260), max, ...(paraCima ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }) })
    setSearch("")
    setOpen(true)
  }

  useEffect(() => {
    if (!open) return
    const fora = (e: any) => {
      if (containerRef.current?.contains(e.target) || listaRef.current?.contains(e.target)) return
      setOpen(false)
    }
    const fechar = (e: any) => { if (!listaRef.current?.contains(e.target)) setOpen(false) }
    document.addEventListener("mousedown", fora)
    window.addEventListener("scroll", fechar, true)
    window.addEventListener("resize", fechar)
    return () => { document.removeEventListener("mousedown", fora); window.removeEventListener("scroll", fechar, true); window.removeEventListener("resize", fechar) }
  }, [open])

  return (
    <div className="space-y-1.5 relative" ref={containerRef}>
      <Label className="text-sm font-medium text-secondary-foreground">{label}</Label>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => (open ? setOpen(false) : abrir())}
        className={cn("w-full h-10 bg-card border rounded-lg flex items-center px-3 text-left transition-colors duration-150", open ? "border-primary" : "border-input hover:bg-muted", FOCO)}
      >
        <span className={cn("text-sm flex-1 truncate", value ? "text-foreground font-medium" : "text-muted-foreground")}>{value || placeholder}</span>
        <ChevronRight aria-hidden className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-150", open && "rotate-90")} />
      </button>

      {open && pos && createPortal(
        <div
          ref={listaRef}
          style={{ position: "fixed", left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom, maxHeight: pos.max }}
          className="z-[300] flex flex-col bg-popover border rounded-lg shadow-md overflow-hidden animate-in fade-in duration-150"
        >
          <div className="p-2 border-b shrink-0">
            <div className="relative">
              <Search aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input
                aria-label="Filtrar"
                className={cn("w-full h-9 bg-card border border-input rounded-lg pl-9 pr-3 text-sm text-foreground", FOCO)}
                placeholder="Filtrar..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                autoFocus
              />
            </div>
          </div>
          <div className="overflow-y-auto py-1 min-h-0">
            {filtered.length === 0 && !(search && canAdd) && <p className="px-4 py-6 text-center text-sm text-muted-foreground">Nada encontrado.</p>}
            {filtered.map((o: string) => {
              const ativo = o === value
              return (
                <button
                  type="button"
                  key={o}
                  onClick={() => { onSelect(o); setOpen(false) }}
                  className={cn("w-full text-left px-4 py-2 text-sm flex items-center justify-between gap-2 outline-none focus-visible:bg-muted", ativo ? "bg-brand-soft text-brand-strong font-semibold" : "text-foreground hover:bg-muted")}
                >
                  <span className="truncate">{o}</span>
                  {ativo && <Check aria-hidden className="h-4 w-4 shrink-0" />}
                </button>
              )
            })}
          </div>
          {search && !options.includes(search.toUpperCase()) && canAdd && (
            <button
              type="button"
              onClick={() => { onAddNew(search.toUpperCase()); onSelect(search.toUpperCase()); setOpen(false) }}
              className="shrink-0 w-full text-left px-4 py-3 text-sm font-semibold text-brand-strong hover:bg-brand-soft border-t outline-none focus-visible:bg-brand-soft"
            >
              + Cadastrar "{search.toUpperCase()}"
            </button>
          )}
        </div>,
        document.body
      )}
    </div>
  )
})

export default function AgendamentoTab() {
  const { logos, user } = useAuth()
  const [loading, setLoading] = useState(false)
  const [searchResults, setSearchResults] = useState<any[]>([])
  const [showDropdown, setShowDropdown] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const [dynamicProcedures, setDynamicProcedures] = useState<string[]>([])
  const [dynamicTypes, setDynamicTypes] = useState<Record<string, string[]>>({})
  const [isManagerOpen, setIsManagerOpen] = useState(false)
  const [isAdmin, setIsAdmin] = useState(false)
  const [isCheckingSlots, setIsCheckingSlots] = useState(false)
  const [slotInfo, setSlotInfo] = useState<any>(null)
  const [lastSaved, setLastSaved] = useState<any>(null)
  const [dateAppointments, setDateAppointments] = useState<any[]>([])
  const [selectedAgendadoDate, setSelectedAgendadoDate] = useState(format(new Date(), 'yyyy-MM-dd'))
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [appointmentSearch, setAppointmentSearch] = useState("")
  
  // Municípios do estado escolhido (lista suspensa, sem digitação livre)
  const [municipios, setMunicipios] = useState<string[]>([])
  const [carregandoMunicipios, setCarregandoMunicipios] = useState(true)

  const [agendaCarregando, setAgendaCarregando] = useState(true)
  const [agendaErro, setAgendaErro] = useState(false)
  const [cancelando, setCancelando] = useState<string | null>(null)
  const [tentou, setTentou] = useState(false)
  const [erroVagas, setErroVagas] = useState(false)
  const [destaque, destacar] = useDestaque()

  // Novos estados para gerenciamento de vagas
  const [selectedProcedureForVagas, setSelectedProcedureForVagas] = useState<string | null>(null)
  const [currentVagasMonth, setCurrentVagasMonth] = useState(new Date())
  const [slotsWithBalances, setSlotsWithBalances] = useState<any[]>([])
  const [isLoadingSlots, setIsLoadingSlots] = useState(false)
  const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  const cadastroEscolhido = useRef(false)
  const [activeExamId, setActiveExamId] = useState<string | null>(null)

  const [formData, setFormData] = useState({
    patient_name: "",
    cpf: "",
    sus: "",
    chave_sisreg: "",
    municipio: "",
    estado: "MA"
  })

  useEffect(() => {
    let vivo = true
    setCarregandoMunicipios(true)
    carregarMunicipios(formData.estado || "MA").then(l => { if (vivo) { setMunicipios(l); setCarregandoMunicipios(false) } })
    return () => { vivo = false }
  }, [formData.estado])

  const [exams, setExams] = useState([{
    id: Math.random().toString(36).substr(2, 9),
    exam_date: format(new Date(), 'yyyy-MM-dd'),
    exam_time: "07:00",
    procedure_name: "",
    exam_type: "",
    isSlotSelected: false
  }])

  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )

  useEffect(() => {
    loadConfig()
    checkAdmin()
  }, [])

  async function checkAdmin() {
    const { data: { user } } = await supabase.auth.getUser()
    if (user) {
      const { data } = await supabase.from('profiles').select('role').eq('id', user.id).single()
      setIsAdmin(data?.role === 'admin')
    }
  }

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowDropdown(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  async function loadConfig() {
    const { data: pData } = await supabase.from("exam_procedures_list").select("name")
    const { data: tData } = await supabase.from("exam_types_list").select("name, procedure_name")
    setDynamicProcedures((pData || []).map(p => p.name))
    const typeMap = (tData || []).reduce((acc: any, curr: any) => {
      if (!acc[curr.procedure_name]) acc[curr.procedure_name] = []
      acc[curr.procedure_name].push(curr.name)
      return acc
    }, {})
    setDynamicTypes(typeMap)
  }

  useEffect(() => {
    if (selectedProcedureForVagas) {
      fetchSlotsWithBalances()
    }
  }, [selectedProcedureForVagas, currentVagasMonth])

  const fetchSlotsWithBalances = async () => {
    setIsLoadingSlots(true)
    setErroVagas(false)
    setSlotsWithBalances([])
    try {
      const start = format(startOfMonth(currentVagasMonth), 'yyyy-MM-dd')
      const end = format(endOfMonth(currentVagasMonth), 'yyyy-MM-dd')

      // 1. Buscar todas as configurações de vagas para o mês e procedimento
      const { data: slotConfigs, error: erroConfig } = await supabase
        .from("exam_slots")
        .select("*")
        .eq("procedure_name", selectedProcedureForVagas)
        .gte("exam_date", start)
        .lte("exam_date", end)

      // 2. Buscar contagem de agendamentos para o mês e procedimento
      const { data: appointments, error: erroOcupadas } = await supabase
        .from("exam_appointments")
        .select("exam_date")
        .eq("procedure_name", selectedProcedureForVagas)
        .neq("status", "cancelado")
        .eq("is_encaixe", false).or("exam_type.is.null,exam_type.neq.SISREG")
        .gte("exam_date", start)
        .lte("exam_date", end)

      // Agrupar agendamentos por data
      const apptCounts: Record<string, number> = {}
      appointments?.forEach(a => {
        apptCounts[a.exam_date] = (apptCounts[a.exam_date] || 0) + 1
      })

      // 3. Mapear dias do mês
      const days = eachDayOfInterval({
        start: startOfMonth(currentVagasMonth),
        end: endOfMonth(currentVagasMonth)
      })

      const todayStr = format(new Date(), 'yyyy-MM-dd')
      const results = days.map(day => {
        const dateStr = format(day, 'yyyy-MM-dd')
        const config = slotConfigs?.find(c => c.exam_date === dateStr)
        const total = config?.total_slots || 0
        const occupied = apptCounts[dateStr] || 0
        return {
          date: day,
          dateStr,
          total,
          occupied,
          balance: total - occupied
        }
      }).filter(d => (d.total > 0 || d.occupied > 0) && d.dateStr >= todayStr) // Mostrar apenas dias futuros ou iguais a hoje que tenham configuração ou agendamentos

      setSlotsWithBalances(results)
      if (erroConfig || erroOcupadas) setErroVagas(true)
    } catch (err) {
      console.error(err)
      setErroVagas(true)
    } finally {
      setIsLoadingSlots(false)
    }
  }

  const maskCPF = (v: string) => {
    v = v.replace(/\D/g, "")
    if (v.length > 11) v = v.substring(0, 11)
    return v.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4")
  }

  const handleNameInput = async (val: string) => {
    const limpar = cadastroEscolhido.current
    cadastroEscolhido.current = false
    setFormData(prev => ({ ...prev, patient_name: val, ...(limpar ? { cpf: "", sus: "", municipio: "", estado: "MA" } : {}) }))
    
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current)

    if (val.length < 3) {
      setSearchResults([])
      setShowDropdown(false)
      return
    }

    searchTimeoutRef.current = setTimeout(async () => {
      setShowDropdown(true)
      try {
        const results = await searchMasterPatients(val)
        setSearchResults(results)
      } catch (e) { }
    }, 400)
  }

  const handleSelectPatient = (patient: any) => {
    cadastroEscolhido.current = true
    setFormData(prev => ({
      ...prev,
      patient_name: (patient.full_name || patient.paciente || "").toUpperCase(),
      cpf: maskCPF(patient.cpf || ""),
      sus: patient.sus || "",
      municipio: patient.municipio || "",
      estado: patient.estado || "MA",
    }))
    setShowDropdown(false)
  }

  const addExam = () => {
    setExams([...exams, {
      id: Math.random().toString(36).substr(2, 9),
      exam_date: format(new Date(), 'yyyy-MM-dd'),
      exam_time: "07:00",
      procedure_name: "",
      exam_type: "",
      isSlotSelected: false
    }])
  }

  const removeExam = (id: string) => {
    if (exams.length <= 1) return
    setExams(prev => prev.filter(e => e.id !== id))
  }

  const updateExam = (id: string, field: string, value: any) => {
    setExams(prev => prev.map(e => {
      if (e.id === id) {
        const updated: any = { ...e, [field]: value }
        
        // Se mudou o procedimento, atualiza o tipo padrão
        if (field === 'procedure_name' && dynamicTypes[value]) {
          updated.exam_type = dynamicTypes[value][0] || ""
        }

        // Horário sugerido: muda com o procedimento; no ultrassom, também com a data
        if (field === 'procedure_name') updated.exam_time = horarioPadrao(updated.procedure_name, updated.exam_date)
        else if (field === 'exam_date' && /ULTRASSOM|ULTRASSONOGRAFIA|USG/i.test(updated.procedure_name)) updated.exam_time = horarioPadrao(updated.procedure_name, value)

        return updated
      }
      return e
    }))
  }

  const handleAddNewType = async (procedure_name: string, new_type: string) => {
    if (!procedure_name || !new_type) return
    try {
      const { error } = await supabase.from("exam_types_list").insert([{ 
        name: new_type.toUpperCase(), 
        procedure_name: procedure_name 
      }])
      if (error) throw error
      await loadConfig()
      avisar("Especificação cadastrada.", "sucesso")
    } catch (e: any) {
      avisar("Erro ao cadastrar especificação: " + e.message)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    // Validação básica inicial antes de abrir a janela
    if (isSubmitting) return
    setTentou(true)
    if (!formData.patient_name.trim()) return
    if (exams.some(x => !x.procedure_name)) return
    
    // Abrir a janela IMEDIATAMENTE no clique para evitar bloqueio de pop-up
    let printWindow = window.open('', '_blank')
    if (printWindow) {
      printWindow.document.write('<html><head><title>Processando...</title></head><body style="display:flex;align-items:center;justify-content:center;height:100vh;font-family:sans-serif;color:#64748b;"><div><p style="font-weight:bold;text-align:center;">Processando agendamento...</p><p style="font-size:12px;text-align:center;">Por favor, não feche esta janela.</p></div></body></html>')
    }

    setIsSubmitting(true)
    try {
      const cleanCPF = formData.cpf.replace(/\D/g, "")
      const sus = formData.sus?.trim()

      // 1. Validações internas e de 30 dias (Re-trigger deploy)
      const hojeStr = format(new Date(), 'yyyy-MM-dd')
      const noPedido: Record<string, number> = {}   // vagas já "usadas" pelos exames anteriores deste mesmo pedido
      const totais: Record<string, number> = {}
      for (const exam of exams) {
        if (!exam.procedure_name || !exam.exam_date) continue

        if (exam.exam_date < hojeStr) {
          avisar(`Data já passou\n\n"${exam.procedure_name}" está com a data ${format(parseISO(exam.exam_date), 'dd/MM/yyyy')}. Escolha hoje ou uma data futura.`, "aviso")
          printWindow?.close()
          setIsSubmitting(false)
          return
        }

        // 30 dias entre exames iguais do próprio pedido (os do banco são checados abaixo)
        const conflitoNoPedido = exams.find(o =>
          o !== exam && o.procedure_name === exam.procedure_name && o.exam_type === exam.exam_type && o.exam_date && o.exam_date !== exam.exam_date &&
          Math.abs(new Date(o.exam_date + 'T00:00:00').getTime() - new Date(exam.exam_date + 'T00:00:00').getTime()) <= 30 * 86400000
        )
        if (conflitoNoPedido) {
          avisar(`Restrição de 30 dias\n\nO pedido tem "${exam.procedure_name} (${exam.exam_type})" em ${format(parseISO(exam.exam_date), 'dd/MM/yyyy')} e em ${format(parseISO(conflitoNoPedido.exam_date), 'dd/MM/yyyy')}. Não é permitido repetir o mesmo exame em menos de 30 dias.`, "aviso")
          printWindow?.close()
          setIsSubmitting(false)
          return
        }

        // Verificação interna: duplicidade no mesmo pedido (Mesmo Procedimento + Mesma Especificação + Mesma Data)
        const sameExamsInOrder = exams.filter(e => 
          e.procedure_name === exam.procedure_name && 
          e.exam_type === exam.exam_type && 
          e.exam_date === exam.exam_date
        )
        if (sameExamsInOrder.length > 1) {
          avisar(`Procedimentos duplicados\n\nVocê está tentando agendar o procedimento "${exam.procedure_name} (${exam.exam_type})" mais de uma vez para este paciente na mesma data.`, "aviso")
          printWindow?.close()
          setIsSubmitting(false)
          return
        }

        // Verificação de 30 dias (Janela móvel)
        const requestedDate = new Date(exam.exam_date + 'T00:00:00')
        const thirtyDaysAgo = format(subDays(requestedDate, 30), 'yyyy-MM-dd')
        const thirtyDaysLater = format(addDays(requestedDate, 30), 'yyyy-MM-dd')

        // Procura por CPF, SUS e nome: o agendamento anterior pode ter sido feito sem um dos documentos
        const paciente = { patient_name: formData.patient_name.toUpperCase(), cpf: cleanCPF, sus }
        const buscas = ([["cpf", cleanCPF], ["sus", sus], ["patient_name", paciente.patient_name]] as const)
          .filter(([, v]) => !!v)
          .map(([campo, v]) => supabase.from("exam_appointments")
            .select("exam_date, patient_name, cpf, sus")
            .eq(campo, v as string)
            .eq("procedure_name", exam.procedure_name)
            .eq("exam_type", exam.exam_type)
            .neq("status", "cancelado")
            .gte("exam_date", thirtyDaysAgo)
            .lte("exam_date", thirtyDaysLater))
        const respostas = await Promise.all(buscas)
        const falha = respostas.find(r => r.error)
        if (falha) throw falha.error
        const anteriores = respostas.flatMap(r => r.data || []).filter(a => mesmoPaciente(a, paciente))

        const emOutroDia = anteriores.find(a => a.exam_date !== exam.exam_date)
        if (emOutroDia) {
          const foundDate = format(parseISO(emOutroDia.exam_date), 'dd/MM/yyyy')
          avisar(`Restrição de 30 dias\n\nO paciente já possui agendamento para "${exam.procedure_name} (${exam.exam_type})" em ${foundDate}.\n\nNão é permitido realizar o mesmo procedimento com a mesma especificação em um intervalo inferior a 30 dias (exceto no mesmo dia).`, "aviso")
          printWindow?.close()
          setIsSubmitting(false)
          return
        }
        if (anteriores.length > 0) {
          printWindow?.close()
          if (!(await confirmar(`Este paciente já tem "${exam.procedure_name} (${exam.exam_type})" marcado em ${format(parseISO(exam.exam_date), 'dd/MM/yyyy')}. Marcar mais um no mesmo dia? Vai ocupar outra vaga.`))) {
            setIsSubmitting(false)
            return
          }
          printWindow = window.open('', '_blank')
        }

        // 2. Validação de vagas (Saldo)
        const { data: config } = await supabase
          .from("exam_slots")
          .select("total_slots")
          .eq("procedure_name", exam.procedure_name)
          .eq("exam_date", exam.exam_date)
          .single()

        const { count } = await supabase
          .from("exam_appointments")
          .select("*", { count: 'exact', head: true })
          .eq("procedure_name", exam.procedure_name)
          .eq("exam_date", exam.exam_date)
          .neq("status", "cancelado")
          .eq("is_encaixe", false).or("exam_type.is.null,exam_type.neq.SISREG")

        const total = config?.total_slots || 0
        const chave = `${exam.procedure_name}|${exam.exam_date}`
        const occupied = (count || 0) + (noPedido[chave] || 0)
        totais[chave] = total

        if (occupied >= total) {
          const dia = format(parseISO(exam.exam_date), 'dd/MM/yyyy')
          avisar(total === 0
            ? `Sem vagas definidas\n\nNão há vagas configuradas para "${exam.procedure_name}" no dia ${dia}. Defina as vagas em Config. Vagas.`
            : `Vagas esgotadas\n\nO procedimento "${exam.procedure_name}" para o dia ${dia} atingiu o limite de ${total} vagas.`, "aviso")
          printWindow?.close()
          setIsSubmitting(false)
          return
        }
        noPedido[chave] = (noPedido[chave] || 0) + 1
      }

      // 3. Efetuar Agendamento
      const inserts = exams.map(exam => ({
        patient_name: formData.patient_name.toUpperCase(),
        cpf: cleanCPF,
        sus: formData.sus,
        chave_sisreg: formData.chave_sisreg,
        municipio: formData.municipio,
        estado: formData.estado,
        exam_date: exam.exam_date,
        exam_time: exam.exam_time,
        procedure_name: exam.procedure_name,
        exam_type: exam.exam_type,
        status: 'agendado',
        receptionist_name: user?.name || "RECEPÇÃO"
      }))

      const { data, error } = await supabase.from("exam_appointments").insert(inserts).select()
      if (error) throw error

      // Conferência final: se outra recepcionista pegou a última vaga ao mesmo tempo, desfaz este pedido
      for (const chave of Object.keys(totais)) {
        const [proc, dia] = chave.split("|")
        const { count: depois } = await supabase.from("exam_appointments").select("*", { count: "exact", head: true })
          .eq("procedure_name", proc).eq("exam_date", dia).neq("status", "cancelado")
          .eq("is_encaixe", false).or("exam_type.is.null,exam_type.neq.SISREG")
        if ((depois || 0) > totais[chave]) {
          await supabase.from("exam_appointments").delete().in("id", (data || []).map((r: any) => r.id))
          avisar(`A última vaga de "${proc}" em ${format(parseISO(dia), 'dd/MM/yyyy')} acabou de ser ocupada por outro agendamento. Nada foi salvo, escolha outro dia.`, "aviso")
          printWindow?.close()
          fetchSlotsWithBalances()
          return
        }
      }

      await upsertMasterPatient({
        full_name: formData.patient_name.toUpperCase(),
        cpf: cleanCPF || undefined,
        sus: formData.sus || undefined,
        estado: formData.estado || undefined,
        municipio: formData.municipio || undefined,
        origem_cadastro: 'exames',
      })

      avisar("Agendamento realizado com sucesso!")
      
      cadastroEscolhido.current = false
      setTentou(false)
      if (inserts.some(i => i.exam_date === selectedAgendadoDate)) {
        destacar(chavePessoa(inserts[0]))
        loadDateAppointments(selectedAgendadoDate)
      }

      // Preencher a janela que já está aberta
      if (data && data.length > 0) {
        printAppointment({ ...data[0], all_procedures: data }, printWindow)
      } else {
        printWindow?.close()
      }

      setFormData({ patient_name: "", cpf: "", sus: "", chave_sisreg: "", municipio: "", estado: "MA" })
      setSelectedProcedureForVagas(null)
      setExams([{
        id: Math.random().toString(36).substr(2, 9),
        exam_date: format(new Date(), 'yyyy-MM-dd'),
        exam_time: "07:00",
        procedure_name: "",
        exam_type: "",
        isSlotSelected: false
      }])
    } catch (err) {
      console.error(err)
      avisar("Erro ao realizar agendamento.")
      printWindow?.close()
    } finally {
      setIsSubmitting(false)
    }
  }

  useEffect(() => {
    setDateAppointments([])
    loadDateAppointments(selectedAgendadoDate)
  }, [selectedAgendadoDate])

  const loadDateAppointments = async (date: string) => {
    setAgendaCarregando(true)
    setAgendaErro(false)
    const { data, error } = await supabase
      .from("exam_appointments")
      .select("*")
      .eq("exam_date", date)
      .neq("status", "cancelado")
      .order("exam_time")
    if (error) setAgendaErro(true)
    else setDateAppointments(data || [])
    setAgendaCarregando(false)
  }

  const groupedAppointments = useMemo(() => {
    const list = appointmentSearch
      ? dateAppointments.filter(a => a.patient_name.toLowerCase().includes(appointmentSearch.toLowerCase()))
      : dateAppointments

    // Agrupa por pessoa (nome + documento) + exam_date (embora a data já esteja filtrada no carregamento)
    const groups: Record<string, any[]> = {}
    list.forEach(a => {
      const k = chavePessoa(a)
      if (!groups[k]) groups[k] = []
      groups[k].push(a)
    })

    return Object.values(groups).map(group => {
      // Retorna o primeiro item como base e anexa a lista completa de procedimentos
      return {
        ...group[0],
        all_procedures: group
      }
    })
  }, [dateAppointments, appointmentSearch])

  const cancelGroup = async (group: any) => {
    const nome = group.patient_name
    const varios = group.all_procedures.length > 1
    if (!(await confirmar(varios ? `Deseja cancelar TODOS os exames de ${nome}?` : `Cancelar o agendamento de ${nome}?`))) return
    setCancelando(chavePessoa(group))
    try {
      const respostas = await Promise.all(group.all_procedures.map((p: any) =>
        supabase.from('exam_appointments').update({ status: 'cancelado' }).eq('id', p.id)))
      if (respostas.some((r: any) => r.error)) avisar('Erro ao cancelar', "erro")
      else avisar(`Agendamento de ${nome} cancelado.`, "sucesso")
      await loadDateAppointments(selectedAgendadoDate)
    } catch (err) {
      console.error(err)
      avisar('Erro ao cancelar')
    } finally {
      setCancelando(null)
    }
  }

  const printAppointment = (appt: any, existingWindow?: Window | null) => {
    // Garantir que temos acesso ao nome e data para o filtro de agrupamento
    const patientName = appt.patient_name || (appt.all_procedures?.[0]?.patient_name)
    const examDate = appt.exam_date || (appt.all_procedures?.[0]?.exam_date)

    if (!patientName) {
      console.error("Dados do paciente ausentes para impressão")
      existingWindow?.close()
      return
    }

    const printWindow = existingWindow || window.open('', '_blank')
    if (!printWindow) return

    // Se não for uma janela existente, escreve um estado inicial
    if (!existingWindow) {
      printWindow.document.write('<html><head><title>Carregando...</title></head><body><div style="padding:20px; font-family:sans-serif;">Gerando comprovante, aguarde...</div></body></html>')
    }

    // Busca todos os exames do mesmo paciente na mesma data para agrupar no comprovante
    const patientAppts = dateAppointments.filter(a =>
      chavePessoa(a) === chavePessoa(appt.patient_name ? appt : appt.all_procedures[0]) &&
      a.exam_date === examDate &&
      a.status !== 'cancelado'
    ).sort((a, b) => (a.exam_time || "").localeCompare(b.exam_time || ""))

    // Se por algum motivo o filtro local falhar, usamos o que veio no appt
    const examsToPrint = patientAppts.length > 0 ? patientAppts : (appt.all_procedures || [appt])

    const needsFasting = examsToPrint.some((a: any) => {
      const p = (a.procedure_name || "").toUpperCase()
      const t = (a.exam_type || "").toUpperCase()

      // Angiotomografia e USG sempre mostram jejum (conforme padrão anterior)
      if (p.includes("ANGIOTOMOGRAFIA") || p.includes("ULTRASSONOGRAFIA") || p.includes("USG")) {
        return true
      }

      // Tomografia normal não precisa de jejum, apenas se tiver "CONTRASTE" no nome ou tipo
      if (p.includes("TOMOGRAFIA")) {
        return p.includes("CONTRASTE") || t.includes("CONTRASTE")
      }

      return false
    })

    const mainAppt = examsToPrint[0] || appt

    // Padrão do sistema de internação: verificar se existe qualquer logo
    const hasAnyLogo = logos.logo_hto || logos.logo_maranhao || logos.logo_instituto || logos.logo_sus

    try {
      const examDateObj = mainAppt.exam_date ? new Date(mainAppt.exam_date.includes('T') ? mainAppt.exam_date : mainAppt.exam_date + 'T00:00:00') : null
      const examWeekday = examDateObj ? examDateObj.toLocaleDateString('pt-BR', { weekday: 'long' }) : ''
      const examDateStr = mainAppt.exam_date
        ? new Date(mainAppt.exam_date.includes('T') ? mainAppt.exam_date : mainAppt.exam_date + 'T00:00:00').toLocaleDateString('pt-BR')
        : '--'

      const content = `
      <!DOCTYPE html><html><head>
        <meta charset="UTF-8">
        <title>Comprovação de Agendamento</title>
        <style>
          @page { size: A4 portrait; margin: 0; }
          body { font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #000000; line-height: 1.4; margin: 0; padding: 0; background: #fff; }
          
          .a4-portrait { display: flex; width: 210mm; height: 297mm; overflow: hidden; }
          .receipt-copy { width: 100%; height: 100%; padding: 10mm; position: relative; box-sizing: border-box; display: flex; flex-direction: column; }

          /* Header */
          .header { display: flex; align-items: flex-start; justify-content: space-between; border-bottom: 2px solid #000000; padding-bottom: 4mm; margin-bottom: 6mm; }
          .logo-box { display: flex; flex-direction: row; gap: 4mm; align-items: center; }
          .logo-hospital { height: 14mm; }
          .logo-invisa { height: 12mm; opacity: 0.9; }
          .logo-gov { height: 12mm; opacity: 0.8; }
          .logo-sus { height: 12mm; opacity: 0.9; }
          .doc-title { text-align: right; }
          .doc-title h1 { margin: 0; font-size: 11pt; color: #000000; text-transform: uppercase; letter-spacing: 0.5px; }
          .doc-title p { margin: 1mm 0 0 0; font-size: 7pt; color: #000000; font-weight: bold; text-transform: uppercase; }

          /* Sections */
          .section { margin-bottom: 5mm; }
          .section-title { font-size: 10pt; font-weight: 800; color: #000000; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 2mm; display: flex; align-items: center; gap: 2mm; border-left: 4px solid #000000; padding-left: 2mm; }
          
          /* Data Grid */
          .data-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 3mm; background: #f8fafc; padding: 3mm; border-radius: 8px; border: 1px solid #f1f5f9; }
          .data-item { display: flex; flex-direction: column; }
          .data-label { font-size: 9pt; font-weight: bold; color: #000000; text-transform: uppercase; margin-bottom: 0.5mm; }
          .data-value { font-size: 12pt; font-weight: 700; color: #000000; overflow: hidden; text-overflow: ellipsis; }
          .full-width { grid-column: span 2; }

          /* Guidelines Box */
          .guidelines { padding: 4mm; background: #f0fdfa; border-radius: 12px; border: 1px solid #ccfbf1; margin-top: auto; }
          .guidelines h3 { margin: 0 0 2mm 0; font-size: 9pt; text-transform: uppercase; color: #000000; }
          .guidelines ul { margin: 0; padding-left: 4mm; font-size: 10pt; color: #000000; }
          .guidelines li { margin-bottom: 1mm; }

          /* Footer */
          .footer { margin-top: 5mm; font-size: 7.5pt; color: #000000; border-top: 1px solid #f1f5f9; padding-top: 3mm; display: flex; justify-content: space-between; align-items: flex-end; }
          .signature { border-top: 1px solid #cbd5e1; width: 45mm; text-align: center; padding-top: 1mm; font-size: 7.5pt; color: #000000; font-weight: bold; text-transform: uppercase; }
          
          @media print { body { -webkit-print-color-adjust: exact; } }
        </style>
      </head><body>
        <div class="a4-portrait">
          <div class="receipt-copy">
            <div class="header">
              <div class="logo-box">
                ${logos.logo_hto ? `<img src="${logos.logo_hto}" class="logo-hospital" />` : `<img src="/images/hto-20nova.png" class="logo-hospital" />`}
                ${logos.logo_instituto ? `<img src="${logos.logo_instituto}" class="logo-invisa" />` : ""}
                ${logos.logo_maranhao ? `<img src="${logos.logo_maranhao}" class="logo-gov" />` : `<img src="/images/logo-20gov.png" class="logo-gov" />`}
                ${logos.logo_sus ? `<img src="${logos.logo_sus}" class="logo-sus" />` : ""}
              </div>
              <div class="doc-title">
                <h1>Exames</h1>
                <p>HTO Caxias</p>
                <p style="font-size: 7pt; margin-top: 2px; color: #000000; font-weight: 800;">VIA PACIENTE</p>
              </div>
            </div>

            <div style="display: flex; align-items: flex-end; justify-content: space-between; border-bottom: 2px solid #000000; padding-bottom: 2mm; margin-bottom: 4mm;">
              <div style="font-size: 17pt; font-weight: 900; color: #000000; text-transform: uppercase; letter-spacing: 0.5px; line-height: 1;">Agendamento de Exames</div>
              <div style="text-align: center; line-height: 1.1; border: 2px solid #000000; border-radius: 2mm; padding: 1.5mm 4mm;">
                <div style="font-size: 8pt; font-weight: bold; color: #000000; text-transform: uppercase; letter-spacing: 0.5px;">Dia do exame</div>
                <div style="font-size: 18pt; font-weight: 900; color: #000000; white-space: nowrap;">${examDateStr}</div>
                <div style="font-size: 8pt; font-weight: bold; color: #000000; text-transform: uppercase;">${examWeekday}</div>
              </div>
            </div>

            <div class="section">
              <div class="section-title">Dados do Paciente</div>
              <div class="data-grid">
                <div class="data-item full-width">
                  <span class="data-label">Paciente</span>
                  <span class="data-value">${mainAppt.patient_name || '--'}</span>
                </div>
                <div class="data-item">
                  <span class="data-label">CPF</span>
                  <span class="data-value">${mainAppt.cpf || '--'}</span>
                </div>
                <div class="data-item">
                  <span class="data-label">Cartão SUS</span>
                  <span class="data-value">${mainAppt.sus || '--'}</span>
                </div>
              </div>
            </div>

            <div class="section" style="flex: 1; min-height: 0;">
              <div class="section-title">Informações dos Exames</div>
              <div class="data-grid" style="grid-template-columns: 1fr 1fr; gap: 2mm 4mm; align-content: start;">
                ${examsToPrint.map((a: any) => `
                  <div style="display: grid; grid-template-columns: auto 1fr; align-items: center; column-gap: 3mm; border-left: 3px solid #000000; padding-left: 2.5mm; margin-bottom: 2mm;">
                    <div style="font-size: 17pt; font-weight: 900; color: #000000; line-height: 1; white-space: nowrap;">${String(a.exam_time || '').slice(0, 5)}</div>
                    <div style="min-width: 0; line-height: 1.2;">
                      <div style="font-size: 9pt; font-weight: bold; color: #000000; text-transform: uppercase;">${a.procedure_name || ''}</div>
                      <div style="font-size: 12pt; font-weight: 700; color: #000000;">${a.exam_type || 'PADRÃO'}</div>
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>

            <div class="guidelines">
              <h3>Orientações</h3>
              <ul>
                <li>Chegar com <strong>20 min</strong> de antecedência.</li>
                <li>Documento com foto e Cartão SUS obrigatórios.</li>
                ${needsFasting ? `
                  <li><strong>JEJUM:</strong> 04 a 06 horas (água permitida).</li>
                  <li>Trazer exames anteriores da região.</li>
                ` : '<li>Não é necessário preparo especial.</li>'}
              </ul>
            </div>

            <div class="footer">
              <div class="footer-info">
                <strong>HTO Caxias</strong> — Serviço de Excelência<br/>
                Impresso em ${new Date().toLocaleString('pt-BR')}<br/>
                <span style="font-size: 5.5pt; color: #000000; margin-top: 1mm; display: block;">Desenvolvido por Guilherme Santos — Avero Agency</span>
              </div>
              <div style="text-align: right;">
                <div style="margin-bottom: 4mm; font-size: 9pt; font-weight: bold; text-transform: uppercase; color: #000000;">
                  Data de Recebimento do Exame: ______/___________________/___________
                </div>
                <div class="signature">
                  Carimbo e Visto
                </div>
              </div>
            </div>
          </div>
        </div>
      </body></html>`

      printWindow.document.open()
      printWindow.document.write(content)
      printWindow.document.close()

      setTimeout(() => {
        if (printWindow.closed) return
        printWindow.print()
      }, 1500)
    } catch (err: any) {
      console.error("Erro na geração:", err)
      printWindow.document.open()
      printWindow.document.write(`
        <div style="padding: 20px; font-family: sans-serif; color: red;">
          <h2>Erro Crítico</h2>
          <p>${err?.message || "Erro de renderização"}</p>
        </div>
      `)
      printWindow.document.close()
    }
  }

  const semProcedimento = exams.some(x => !x.procedure_name)
  const semVaga = exams.some(x => !x.isSlotSelected)
  const etapaAtual = !formData.patient_name ? 0 : semProcedimento ? 1 : semVaga ? 2 : 3

  return (
    <div className="space-y-4 animate-in fade-in duration-150 relative">
      <CabecalhoPagina
        icon={ICONES.agendar}
        titulo="Agendamentos"
        descricao="Paciente, exame e vaga em um só lugar"
        meio={
          <Etapas
            className="p-2"
            atual={etapaAtual}
            itens={[
              { rotulo: "Paciente", icon: ICONES.paciente },
              { rotulo: "Exame", icon: ICONES.exames },
              { rotulo: "Data", icon: ICONES.data },
              { rotulo: "Confirmação", icon: ICONES.confirmar },
            ]}
          />
        }
        acoes={
          <Button onClick={() => setIsManagerOpen(true)} type="button" variant="outline" className="h-9 gap-2">
            <Settings2 className="h-4 w-4" /> Ajustes oficiais
          </Button>
        }
      />

      <Grade>
        <form noValidate onSubmit={handleSubmit} className="col-span-12 xl:col-span-8 min-w-0 space-y-4">
            <Secao icon={ICONES.paciente} titulo="Paciente" detalhe="Busque um cadastro existente ou digite um novo">
              <div className="grid grid-cols-1 md:grid-cols-6 gap-4">
                <div className="md:col-span-6 space-y-1.5 relative" ref={dropdownRef}>
                  <Label className={ROTULO}>Nome completo do paciente</Label>
                  <div className="relative">
                    <Input
                      required
                      autoComplete="off"
                      placeholder="Buscar ou digitar nome..."
                      value={formData.patient_name}
                      onChange={e => handleNameInput(e.target.value)}
                      aria-invalid={tentou && !formData.patient_name.trim()}
                      className={cn(CAMPO, "pl-10")}
                    />
                    <Search aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  </div>
                  {tentou && !formData.patient_name.trim() && <p role="alert" className="text-sm font-medium text-destructive">Informe o nome do paciente.</p>}
                  {showDropdown && (
                    <div className="absolute z-50 mt-1 w-full bg-popover border rounded-lg shadow-md overflow-hidden animate-in fade-in duration-150">
                      <div className="max-h-60 overflow-y-auto divide-y">
                        {searchResults.length > 0 ? (
                          searchResults.map(p => (
                            <button key={p.id} type="button" onClick={() => handleSelectPatient(p)} className="w-full text-left px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-muted outline-none focus-visible:bg-muted">
                              <div className="min-w-0">
                                <p className="font-semibold text-sm text-foreground truncate">{p.full_name || p.paciente}</p>
                                <p className="text-xs text-muted-foreground mt-0.5">CPF: {maskCPF(p.cpf || "")} {p.municipio ? `• ${p.municipio}` : ''}</p>
                              </div>
                              <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground" />
                            </button>
                          ))
                        ) : (
                          <div className="p-4 text-center text-sm text-muted-foreground">Nenhum cadastro encontrado. <span className="font-semibold text-foreground">Deseja cadastrar como novo?</span></div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div className="md:col-span-2 space-y-1.5">
                  <Label className={ROTULO}>CPF</Label>
                  <div className="relative">
                    <Input value={formData.cpf} onChange={e => setFormData(p => ({ ...p, cpf: maskCPF(e.target.value) }))} className={cn(CAMPO, "pl-10 tabular-nums")} placeholder="000.000.000-00" />
                    <CreditCard aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  </div>
                </div>

                <div className="md:col-span-2 space-y-1.5">
                  <Label className={ROTULO}>Cartão SUS</Label>
                  <div className="relative">
                    <Input value={maskCNS(formData.sus)} inputMode="numeric" onChange={e => setFormData(p => ({ ...p, sus: soDigitos(e.target.value).slice(0, 15) }))} className={cn(CAMPO, "pl-10 tabular-nums")} placeholder="000 0000 0000 0000" />
                    <Users aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  </div>
                </div>

                <div className="md:col-span-2 space-y-1.5">
                  <Label className={ROTULO}>Chave SISREG</Label>
                  <div className="relative">
                    <Input value={formData.chave_sisreg} onChange={e => setFormData(p => ({ ...p, chave_sisreg: e.target.value }))} className={cn(CAMPO, "pl-10")} placeholder="Apenas números" />
                    <FileText aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  </div>
                </div>

                <div className="md:col-span-2 space-y-1.5">
                  <Label className={ROTULO}>UF</Label>
                  <Select value={formData.estado || "MA"} onValueChange={(uf) => setFormData(p => ({ ...p, estado: uf, municipio: "" }))}>
                    <SelectTrigger className="w-full !h-10 rounded-lg !bg-card border border-input text-sm">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="z-[300] max-h-72 min-w-[5rem]">
                      {estados.map(e => <SelectItem key={e.sigla} value={e.sigla}>{e.sigla}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>

                <div className="md:col-span-4 space-y-1.5 min-w-0">
                  <Label className={ROTULO}>Município</Label>
                  <ListaBusca
                    valor={formData.municipio}
                    opcoes={municipios}
                    onChange={(m) => setFormData(p => ({ ...p, municipio: m }))}
                    placeholder="Selecione o município"
                    buscaPlaceholder="Digite o nome..."
                    vazio="Nenhum município encontrado."
                    carregando={carregandoMunicipios}
                    className="!h-10 !rounded-lg !bg-card !border-input text-sm !font-medium"
                    largura={320}
                  />
                </div>
              </div>
            </Secao>

            <Secao icon={ICONES.exames} titulo="Exames" detalhe="Escolha o procedimento e a vaga disponível">
              <div className="space-y-4 min-w-0">
                  {exams.map((exam, idx) => (
                    <div key={exam.id} className="space-y-4">
                      <div className="p-3 rounded-xl border bg-muted/40">
                        <div className="flex flex-wrap items-end gap-3">
                          <div className="flex-1 min-w-[220px] space-y-1.5">
                            <Label className={ROTULO}>Procedimento {idx + 1}</Label>
                            <div className="flex items-center gap-2">
                              <select
                                aria-label={`Procedimento ${idx + 1}`}
                                aria-invalid={tentou && !exam.procedure_name}
                                value={exam.procedure_name || ""}
                                onChange={e => {
                                  const val = e.target.value
                                  updateExam(exam.id, 'procedure_name', val)
                                  updateExam(exam.id, 'isSlotSelected', false) // Reset selection if procedure changes
                                  setSelectedProcedureForVagas(val)
                                  setActiveExamId(exam.id)
                                }}
                                className={cn("w-full min-w-0 h-10 bg-card border border-input px-3 rounded-lg text-sm font-medium text-foreground", FOCO)}
                              >
                                <option value="">Selecione um procedimento...</option>
                                {dynamicProcedures.map(p => <option key={p} value={p}>{p}</option>)}
                              </select>
                              {exams.length > 1 && (
                                <button type="button" onClick={() => removeExam(exam.id)} aria-label={`Remover exame ${idx + 1}`} title="Remover exame" className={cn("h-10 w-10 shrink-0 grid place-items-center rounded-lg border border-input text-destructive hover:bg-muted", FOCO)}>
                                  <Trash2 aria-hidden className="h-4 w-4" />
                                </button>
                              )}
                            </div>
                            {tentou && !exam.procedure_name && <p role="alert" className="text-sm font-medium text-destructive">Selecione o procedimento.</p>}
                          </div>

                          {exam.isSlotSelected && (
                            <>
                              <div className="flex-1 min-w-[180px]">
                                <SearchableAdder
                                  label="Especificação"
                                  placeholder="Selecione..."
                                  value={exam.exam_type}
                                  options={dynamicTypes[exam.procedure_name] || []}
                                  onSelect={(v: string) => updateExam(exam.id, 'exam_type', v)}
                                  canAdd={!!exam.procedure_name}
                                  onAddNew={(v: string) => handleAddNewType(exam.procedure_name, v)}
                                />
                              </div>
                              <div className="w-[170px] space-y-1.5">
                                <Label className={ROTULO}>Data</Label>
                                <Input type="date" value={exam.exam_date} onChange={e => updateExam(exam.id, 'exam_date', e.target.value)} className={CAMPO} />
                              </div>
                              <div className="w-[130px] space-y-1.5">
                                <Label className={ROTULO}>Horário</Label>
                                <Input type="time" value={String(exam.exam_time || "").slice(0, 5)} onChange={e => updateExam(exam.id, 'exam_time', e.target.value)} className={CAMPO} />
                              </div>
                            </>
                          )}

                        </div>
                      </div>

                      {/* Vagas: só quando há procedimento e a vaga ainda não foi escolhida */}
                      {!exam.isSlotSelected && exam.procedure_name && (
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-semibold text-foreground flex items-center gap-2 min-w-0">
                              <CalendarDays aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground" /> Escolha a data: {exam.procedure_name}
                            </p>
                            <div className="flex items-center gap-2">
                            {isLoadingSlots && <Loader2 aria-label="Carregando vagas" className="h-4 w-4 animate-spin text-muted-foreground" />}
                            <div className="flex items-center gap-1">
                              <Button type="button" aria-label="Mês anterior" onClick={() => setCurrentVagasMonth(subMonths(currentVagasMonth, 1))} variant="outline" className="h-10 w-10 p-0">
                                <ChevronRight className="h-4 w-4 rotate-180" />
                              </Button>
                              <div className="text-sm font-medium capitalize text-foreground px-2 h-10 flex items-center min-w-[100px] justify-center tabular-nums">
                                {format(currentVagasMonth, 'MMM yyyy', { locale: ptBR })}
                              </div>
                              <Button type="button" aria-label="Próximo mês" onClick={() => setCurrentVagasMonth(addMonths(currentVagasMonth, 1))} variant="outline" className="h-10 w-10 p-0">
                                <ChevronRight className="h-4 w-4" />
                              </Button>
                            </div>
                            </div>
                          </div>

                          <div className="max-h-[420px] overflow-y-auto grid grid-cols-2 md:grid-cols-4 gap-2 p-1">
                            {isLoadingSlots ? (
                              [0, 1, 2, 3].map(i => <Skeleton key={i} className="h-24 rounded-xl" />)
                            ) : erroVagas ? (
                              <div role="alert" className="col-span-full rounded-xl border border-red-200 bg-red-50 py-6 text-center text-sm text-red-800">
                                Não foi possível carregar as vagas.
                                <Button type="button" variant="outline" size="sm" onClick={fetchSlotsWithBalances} className="ml-3">Tentar de novo</Button>
                              </div>
                            ) : slotsWithBalances.length === 0 ? (
                              <div className="col-span-full border border-dashed rounded-xl py-8 text-center text-sm text-muted-foreground">
                                Nenhuma vaga configurada para este período.
                              </div>
                            ) : (
                              slotsWithBalances.map((s, i) => {
                                const esgotado = s.balance <= 0
                                const pct = s.total > 0 ? Math.min(100, Math.round((s.occupied / s.total) * 100)) : 100
                                const quase = !esgotado && pct >= 80
                                return (
                                  <button key={i} type="button" disabled={esgotado}
                                    onClick={() => { updateExam(exam.id, 'exam_date', s.dateStr); updateExam(exam.id, 'isSlotSelected', true) }}
                                    className={cn("min-w-0 text-left flex flex-col gap-2 p-3 rounded-xl border transition-colors duration-150", FOCO, esgotado ? "bg-muted cursor-not-allowed" : "bg-card hover:border-primary hover:bg-brand-soft")}>
                                    <span className="flex items-baseline gap-1.5">
                                      <b className="text-2xl font-semibold tabular-nums leading-none text-foreground">{format(s.date, "dd")}</b>
                                      <span className="text-xs text-muted-foreground truncate">{format(s.date, "MMM", { locale: ptBR })} · {format(s.date, "EEE", { locale: ptBR })}</span>
                                    </span>
                                    <span className="block h-1.5 rounded-full bg-muted overflow-hidden"><span className={cn("block h-full rounded-full", esgotado ? "bg-destructive" : quase ? "bg-amber-500" : "bg-chart")} style={{ width: `${pct}%` }} /></span>
                                    <span className={cn("text-xs flex items-center gap-1", esgotado ? "text-destructive font-semibold" : quase ? "text-amber-800 font-semibold" : "text-muted-foreground")}>
                                      {(esgotado || quase) && <AlertCircle aria-hidden className="h-3 w-3 shrink-0" />}
                                      {esgotado ? "Esgotado" : <span><b className="tabular-nums">{s.balance}</b> {s.balance === 1 ? "livre" : "livres"} de {s.total}</span>}
                                    </span>
                                  </button>
                                )
                              })
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}

                  <Button type="button" onClick={addExam} variant="outline" className="w-full h-10 border-dashed gap-2">
                    <PlusCircle className="h-4 w-4" /> Adicionar outro exame
                  </Button>
              </div>
            </Secao>

            <PainelLateral
              className="xl:static xl:max-h-none [&>div:first-child]:bg-brand-soft [&>div:first-child]:rounded-t-3xl"
              icon={ICONES.formulario}
              titulo="Resumo"
              detalhe="Confira antes de confirmar"
              rodape={
                <BotaoOcupado type="submit" ocupado={isSubmitting} textoOcupado="Agendando..." className="h-11 w-full gap-2">
                  <CheckCircle2 className="h-4 w-4" />
                  Confirmar agendamento
                </BotaoOcupado>
              }
            >
              <div>
                <p className="text-xs text-muted-foreground">Paciente</p>
                <p className="text-base font-semibold text-foreground break-words">{formData.patient_name || "Não informado"}</p>
                {(formData.cpf || formData.municipio) && (
                  <p className="text-xs text-muted-foreground">{[formData.cpf, formData.municipio].filter(Boolean).join(" · ")}</p>
                )}
              </div>
              <ul className="divide-y border-t">
                {exams.map((exam, idx) => (
                  <li key={exam.id} className="py-2.5">
                    <p className="text-sm font-semibold text-foreground">{exam.procedure_name || `Exame ${idx + 1}: sem procedimento`}</p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {exam.isSlotSelected && exam.exam_date
                        ? [exam.exam_type, format(parseISO(exam.exam_date), "dd/MM/yyyy"), String(exam.exam_time || "").slice(0, 5)].filter(Boolean).join(" · ")
                        : "Vaga ainda não escolhida"}
                    </p>
                  </li>
                ))}
              </ul>
            </PainelLateral>
        </form>

      {/* AGENDA DO DIA: lista compacta ao lado do formulário */}
        <Cartao icon={ICONES.agenda} titulo="Agenda do dia" className="col-span-12 xl:col-span-4"
          detalhe={`${groupedAppointments.length} ${groupedAppointments.length === 1 ? "paciente" : "pacientes"}`}
          filtros={<div className="w-full space-y-3">
            <div className="w-full">
              <div className="flex items-center gap-2">
                <button type="button" aria-label="Dia anterior" onClick={() => setSelectedAgendadoDate(format(addDays(parseISO(selectedAgendadoDate), -1), "yyyy-MM-dd"))} className={BOTAO_ICONE}><ChevronRight aria-hidden className="h-4 w-4 rotate-180" /></button>
                <label className="relative flex-1 h-10 rounded-full border border-input flex items-center justify-center gap-2 cursor-pointer hover:bg-muted focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2">
                  <CalendarDays aria-hidden className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm font-semibold tabular-nums">{(() => { try { return format(parseISO(selectedAgendadoDate), "dd/MM/yyyy") } catch { return "--/--/----" } })()}</span>
                  <input type="date" value={selectedAgendadoDate} onChange={e => e.target.value && setSelectedAgendadoDate(e.target.value)} onClick={e => (e.currentTarget as any).showPicker?.()} aria-label="Escolher data" className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
                </label>
                <button type="button" aria-label="Próximo dia" onClick={() => setSelectedAgendadoDate(format(addDays(parseISO(selectedAgendadoDate), 1), "yyyy-MM-dd"))} className={BOTAO_ICONE}><ChevronRight aria-hidden className="h-4 w-4" /></button>
              </div>
              <p className="mt-2 text-xs text-muted-foreground lowercase first-letter:uppercase text-center">{(() => { try { return format(parseISO(selectedAgendadoDate), "EEEE, dd 'de' MMMM", { locale: ptBR }) } catch { return "" } })()}</p>
            </div>
            <div className="w-full">
              <div className="relative">
                <Input aria-label="Localizar paciente" value={appointmentSearch} onChange={e => setAppointmentSearch(e.target.value)} className={cn(CAMPO, "pl-10 rounded-full")} placeholder="Localizar paciente…" />
                <Search aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              </div>
            </div>
          </div>}>
          <Listagem<any>
            className={cn(LISTA_NO_CARTAO, "@max-2xl:[&_tbody_tr]:flex @max-2xl:[&_tbody_tr]:items-center @max-2xl:[&_tbody_tr]:gap-2 @max-2xl:[&_tbody_tr]:px-3 @max-2xl:[&_tbody_tr]:py-2 [&_tbody_td:first-child]:flex-1 [&_tbody_td:first-child>div>span]:hidden [&_tbody_td:last-child_button]:h-8 [&_tbody_td:last-child_button]:w-8 @2xl:[&_tbody_td]:py-2")}
            alturaMaxima={null}
            rotulo="Agenda do dia"
            itens={groupedAppointments}
            chave={g => chavePessoa(g)}
            nome={g => g.patient_name}
            meta={g => (
              <>
                <b className="font-semibold text-foreground">{String(g.exam_time || "").slice(0, 5)}</b>
                {" · "}
                {g.all_procedures.map((p: any) => p.exam_time && String(p.exam_time).slice(0, 5) !== String(g.exam_time || "").slice(0, 5) ? `${p.procedure_name} (${String(p.exam_time).slice(0, 5)})` : p.procedure_name).join(", ")}
              </>
            )}
            acoes={g => [
              { rotulo: "Imprimir", icon: Printer, onClick: () => printAppointment(g) },
              { rotulo: "Cancelar agendamento", icon: Trash2, perigo: true, onClick: () => cancelGroup(g), ocupado: cancelando === chavePessoa(g), desabilitado: !!cancelando },
            ]}
            destaque={destaque}
            porPagina={15}
            chaveFiltro={`${selectedAgendadoDate}|${appointmentSearch}`}
            carregando={agendaCarregando}
            erro={agendaErro}
            onTentarNovamente={() => loadDateAppointments(selectedAgendadoDate)}
            vazio={{
              icon: ICONES.data,
              titulo: "Nenhum agendamento",
              dica: "para esta data",
              filtros: appointmentSearch ? [`Busca: ${appointmentSearch}`] : [],
              acao: appointmentSearch ? { rotulo: "Limpar busca", onClick: () => setAppointmentSearch("") } : undefined,
            }}
          />
        </Cartao>
      </Grade>

      <ExamManagerModal isOpen={isManagerOpen} onOpenChange={setIsManagerOpen} onUpdate={loadConfig} />
    </div>
  )
}
