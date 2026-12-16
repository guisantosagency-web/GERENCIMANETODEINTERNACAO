"use client"

import { useState, useEffect, useMemo, useRef, memo } from "react"
import { maskCNS, soDigitos } from "@/lib/mascaras"
import { createBrowserClient } from "@supabase/ssr"
import { createPortal } from "react-dom"
import {
  CalendarDays, Search, User, Users, CreditCard, ClipboardList,
  Trash2, Plus, Clock, FileText, Settings2, PlusCircle,
  CheckCircle2, AlertCircle, Loader2, ChevronRight, Printer, Activity, MapPin, Check
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { format, parseISO, addMonths, subMonths, subDays, addDays, startOfMonth, endOfMonth, eachDayOfInterval, isSameMonth, isToday } from "date-fns"
import { ptBR } from "date-fns/locale"
import { cn } from "@/lib/utils"
import { searchMasterPatients, upsertMasterPatient } from "@/lib/patient-search"
import { ExamManagerModal } from "@/components/exam-manager-modal"
import { useAuth } from "@/lib/auth-context"


import { avisar, confirmar } from "@/lib/feedback"
import { ListaBusca } from "@/components/lista-busca"
import { carregarMunicipios } from "@/components/recolhimento-dados"
import { estados } from "@/lib/brazil-cities"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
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
    <div className="space-y-1 relative" ref={containerRef}>
      <Label className="text-[13px] font-semibold text-slate-700 ml-0.5">{label}</Label>
      <button
        type="button"
        onClick={() => (open ? setOpen(false) : abrir())}
        className={`w-full h-12 bg-white border rounded-xl flex items-center px-4 text-left transition-all shadow-sm ${open ? "border-teal-500 ring-4 ring-teal-500/15" : "border-slate-300 hover:border-teal-400"}`}
      >
        <span className={`text-xs font-semibold uppercase flex-1 truncate ${value ? "text-slate-800" : "text-slate-400"}`}>{value || placeholder}</span>
        <ChevronRight className={`h-4 w-4 shrink-0 transition-transform ${open ? "rotate-90 text-teal-500" : "text-slate-400"}`} />
      </button>

      {open && pos && createPortal(
        <div
          ref={listaRef}
          style={{ position: "fixed", left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom, maxHeight: pos.max }}
          className="z-[300] flex flex-col bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95"
        >
          <div className="p-2.5 border-b border-slate-100 bg-slate-50 shrink-0">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                className="w-full h-10 bg-white border border-slate-300 rounded-xl pl-9 pr-3 text-xs font-semibold text-slate-800 outline-none focus:border-teal-500 focus:ring-4 focus:ring-teal-500/15"
                placeholder="Filtrar..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                autoFocus
              />
            </div>
          </div>
          <div className="overflow-y-auto py-1 min-h-0">
            {filtered.length === 0 && !(search && canAdd) && <p className="px-4 py-6 text-center text-xs text-slate-400">Nada encontrado.</p>}
            {filtered.map((o: string) => {
              const ativo = o === value
              return (
                <button
                  type="button"
                  key={o}
                  onClick={() => { onSelect(o); setOpen(false) }}
                  className={`w-full text-left px-4 py-2.5 text-xs font-semibold uppercase flex items-center justify-between gap-2 transition-colors ${ativo ? "bg-teal-50 text-teal-700" : "text-slate-700 hover:bg-slate-50 hover:text-teal-700"}`}
                >
                  <span className="truncate">{o}</span>
                  {ativo && <Check className="h-4 w-4 shrink-0 text-teal-600" />}
                </button>
              )
            })}
          </div>
          {search && !options.includes(search.toUpperCase()) && canAdd && (
            <button
              type="button"
              onClick={() => { onAddNew(search.toUpperCase()); onSelect(search.toUpperCase()); setOpen(false) }}
              className="shrink-0 w-full text-left px-4 py-3 text-xs font-bold text-teal-700 bg-teal-50 hover:bg-teal-100 border-t border-teal-100"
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

  // Novos estados para gerenciamento de vagas
  const [selectedProcedureForVagas, setSelectedProcedureForVagas] = useState<string | null>(null)
  const [currentVagasMonth, setCurrentVagasMonth] = useState(new Date())
  const [slotsWithBalances, setSlotsWithBalances] = useState<any[]>([])
  const [isLoadingSlots, setIsLoadingSlots] = useState(false)
  const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null)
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
    try {
      const start = format(startOfMonth(currentVagasMonth), 'yyyy-MM-dd')
      const end = format(endOfMonth(currentVagasMonth), 'yyyy-MM-dd')

      // 1. Buscar todas as configurações de vagas para o mês e procedimento
      const { data: slotConfigs } = await supabase
        .from("exam_slots")
        .select("*")
        .eq("procedure_name", selectedProcedureForVagas)
        .gte("exam_date", start)
        .lte("exam_date", end)

      // 2. Buscar contagem de agendamentos para o mês e procedimento
      const { data: appointments } = await supabase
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
    } catch (err) {
      console.error(err)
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
    setFormData(prev => ({ ...prev, patient_name: val }))
    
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

        // Lógica de horário padrão para Ultrassom conforme o dia da semana
        const isUSG = (updated.procedure_name || "").toUpperCase().includes("ULTRASSONOGRAFIA") || 
                      (updated.procedure_name || "").toUpperCase().includes("ULTRASSOM") || 
                      (updated.procedure_name || "").toUpperCase().includes("USG")

        if (isUSG && (field === 'exam_date' || field === 'procedure_name')) {
          const dateStr = updated.exam_date
          if (dateStr) {
            const date = new Date(dateStr + 'T00:00:00')
            const day = date.getDay()
            if (day === 2) updated.exam_time = "09:00" // Terça
            else if (day === 4) updated.exam_time = "07:00" // Quinta
            else if (day === 5) updated.exam_time = "14:00" // Sexta
          }
        }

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
    } catch (e: any) {
      avisar("Erro ao cadastrar especificação: " + e.message)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    // Validação básica inicial antes de abrir a janela
    if (!formData.patient_name) return
    if (exams.some(x => !x.procedure_name)) { avisar("Selecione o procedimento do exame antes de confirmar."); return }
    
    // Abrir a janela IMEDIATAMENTE no clique para evitar bloqueio de pop-up
    const printWindow = window.open('', '_blank')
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
          avisar(`⚠️ DATA JÁ PASSOU!\n\n"${exam.procedure_name}" está com a data ${format(parseISO(exam.exam_date), 'dd/MM/yyyy')}. Escolha hoje ou uma data futura.`)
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
          avisar(`⚠️ RESTRIÇÃO DE 30 DIAS!\n\nO pedido tem "${exam.procedure_name} (${exam.exam_type})" em ${format(parseISO(exam.exam_date), 'dd/MM/yyyy')} e em ${format(parseISO(conflitoNoPedido.exam_date), 'dd/MM/yyyy')}. Não é permitido repetir o mesmo exame em menos de 30 dias.`)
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
          avisar(`⚠️ PROCEDIMENTOS DUPLICADOS!\n\nVocê está tentando agendar o procedimento "${exam.procedure_name} (${exam.exam_type})" mais de uma vez para este paciente na mesma data.`)
          printWindow?.close()
          setIsSubmitting(false)
          return
        }

        // Verificação de 30 dias (Janela móvel)
        const requestedDate = new Date(exam.exam_date + 'T00:00:00')
        const thirtyDaysAgo = format(subDays(requestedDate, 30), 'yyyy-MM-dd')
        const thirtyDaysLater = format(addDays(requestedDate, 30), 'yyyy-MM-dd')

        let duplicateQuery = supabase
          .from("exam_appointments")
          .select("exam_date, procedure_name, exam_type")
          .eq("procedure_name", exam.procedure_name)
          .eq("exam_type", exam.exam_type) // Agora filtra pela especificação
          .neq("exam_date", exam.exam_date) // Ignora a mesma data (permite duplicatas no mesmo dia)
          .neq("status", "cancelado")
          .gte("exam_date", thirtyDaysAgo)
          .lte("exam_date", thirtyDaysLater)

        if (cleanCPF) {
          duplicateQuery = duplicateQuery.eq("cpf", cleanCPF)
        } else if (sus) {
          duplicateQuery = duplicateQuery.eq("sus", sus)
        } else {
          duplicateQuery = duplicateQuery.eq("patient_name", formData.patient_name.toUpperCase())
        }

        const { data: existingAppts } = await duplicateQuery.limit(1)

        if (existingAppts && existingAppts.length > 0) {
          const foundDate = format(parseISO(existingAppts[0].exam_date), 'dd/MM/yyyy')
          avisar(`⚠️ RESTRIÇÃO DE 30 DIAS!\n\nO paciente já possui agendamento para "${exam.procedure_name} (${exam.exam_type})" em ${foundDate}.\n\nNão é permitido realizar o mesmo procedimento com a mesma especificação em um intervalo inferior a 30 dias (exceto no mesmo dia).`)
          printWindow?.close()
          setIsSubmitting(false)
          return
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
            ? `⚠️ SEM VAGAS DEFINIDAS!\n\nNão há vagas configuradas para "${exam.procedure_name}" no dia ${dia}. Defina as vagas em Config. Vagas.`
            : `⚠️ VAGAS ESGOTADAS!\n\nO procedimento "${exam.procedure_name}" para o dia ${dia} atingiu o limite de ${total} vagas.`)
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
          avisar(`⚠️ A última vaga de "${proc}" em ${format(parseISO(dia), 'dd/MM/yyyy')} acabou de ser ocupada por outro agendamento. Nada foi salvo, escolha outro dia.`)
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
        exam_time: format(new Date(), 'HH:mm'),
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
    loadDateAppointments(selectedAgendadoDate)
  }, [selectedAgendadoDate])

  const loadDateAppointments = async (date: string) => {
    const { data } = await supabase
      .from("exam_appointments")
      .select("*")
      .eq("exam_date", date)
      .neq("status", "cancelado")
      .order("exam_time")
    setDateAppointments(data || [])
  }

  const groupedAppointments = useMemo(() => {
    const list = appointmentSearch
      ? dateAppointments.filter(a => a.patient_name.toLowerCase().includes(appointmentSearch.toLowerCase()))
      : dateAppointments

    // Agrupa por patient_name + exam_date (embora a data já esteja filtrada no carregamento)
    const groups: Record<string, any[]> = {}
    list.forEach(a => {
      if (!groups[a.patient_name]) groups[a.patient_name] = []
      groups[a.patient_name].push(a)
    })

    return Object.values(groups).map(group => {
      // Retorna o primeiro item como base e anexa a lista completa de procedimentos
      return {
        ...group[0],
        all_procedures: group
      }
    })
  }, [dateAppointments, appointmentSearch])

  const cancelAppointment = async (id: string, name: string) => {
    if (!(await confirmar(`Cancelar o agendamento de ${name}?`))) return
    try {
      await supabase.from('exam_appointments').update({ status: 'cancelado' }).eq('id', id)
      loadDateAppointments(selectedAgendadoDate)
    } catch (err) {
      console.error(err)
      avisar('Erro ao cancelar')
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
      a.patient_name === patientName &&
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

  return (
    <div className="space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-700 relative">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-8">

        {/* FORM SIDE */}
        <div className="xl:col-span-8 flex flex-col gap-6">
          <div className="bg-white rounded-3xl p-6 lg:p-8 shadow-sm border border-slate-200/70 relative">
            <div className="-mx-6 lg:-mx-8 -mt-6 lg:-mt-8 mb-8 px-6 lg:px-8 py-6 rounded-t-3xl bg-gradient-to-r from-teal-700 via-teal-600 to-emerald-500 text-white flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="h-14 w-14 bg-white/15 border border-white/25 rounded-2xl grid place-items-center">
                  <CalendarDays className="h-7 w-7" />
                </div>
                <div>
                  <h2 className="text-2xl font-bold leading-tight">Novo agendamento de exame</h2>
                  <p className="text-sm text-teal-50/80 font-medium">Paciente, exame e vaga em um só lugar</p>
                </div>
              </div>
              <Button onClick={() => setIsManagerOpen(true)} type="button" variant="ghost" className="bg-white/15 hover:bg-white/25 text-white border border-white/25 font-semibold text-xs gap-2 rounded-xl h-10 hover:text-white">
                <Settings2 className="h-4 w-4" /> Ajustes Oficiais
              </Button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-8">
              <div className="grid grid-cols-1 md:grid-cols-6 gap-5">

                <div className="md:col-span-6"><TituloSecao n={1} titulo="Paciente" detalhe="Busque um cadastro existente ou digite um novo" /></div>

                {/* Paciente Section */}
                <div className="md:col-span-6 space-y-1 relative" ref={dropdownRef}>
                  <Label className="text-[13px] font-semibold text-slate-700 ml-0.5">Nome Completo do Paciente</Label>
                  <div className="relative group">
                    <Input
                      required
                      autoComplete="off"
                      placeholder="BUSCAR OU DIGITAR NOME..."
                      value={formData.patient_name}
                      onChange={e => handleNameInput(e.target.value)}
                      className="h-14 pl-12 !bg-white border-slate-300 rounded-xl text-sm font-semibold uppercase text-slate-800 shadow-sm focus-visible:border-teal-500 focus-visible:ring-4 focus-visible:ring-teal-500/15"
                    />
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400 group-focus-within:text-teal-500" />
                  </div>
                  {showDropdown && (
                    <div className="absolute z-50 mt-1 w-full bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden animate-in fade-in zoom-in-95">
                      <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
                        {searchResults.length > 0 ? (
                          searchResults.map(p => (
                            <button key={p.id} type="button" onClick={() => handleSelectPatient(p)} className="w-full text-left px-5 py-3 flex items-center justify-between hover:bg-slate-50 group transition-all text-slate-700">
                              <div>
                                <p className="font-bold uppercase text-[11px] tracking-tight group-hover:text-teal-600">{p.full_name || p.paciente}</p>
                                <p className="text-[9px] text-slate-500 font-bold mt-0.5">CPF: {maskCPF(p.cpf || "")} {p.municipio ? `• ${p.municipio}` : ''}</p>
                              </div>
                              <ChevronRight className="h-4 w-4 text-slate-300 group-hover:text-teal-500" />
                            </button>
                          ))
                        ) : (
                          <div className="p-5 text-center text-[10px] font-bold uppercase text-slate-500">Nenhum cadastro encontrado. <span className="text-teal-600">Deseja cadastrar como novo?</span></div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div className="md:col-span-2 space-y-1">
                  <Label className="text-[13px] font-semibold text-slate-700 ml-0.5">CPF</Label>
                  <div className="relative">
                    <Input value={formData.cpf} onChange={e => setFormData(p => ({ ...p, cpf: maskCPF(e.target.value) }))} className="h-12 pl-10 !bg-white border-slate-300 rounded-xl text-sm font-semibold text-slate-800 shadow-sm focus-visible:border-teal-500 focus-visible:ring-4 focus-visible:ring-teal-500/15" placeholder="000.000.000-00" />
                    <CreditCard className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  </div>
                </div>

                <div className="md:col-span-2 space-y-1">
                  <Label className="text-[13px] font-semibold text-slate-700 ml-0.5">Cartão SUS</Label>
                  <div className="relative">
                    <Input value={maskCNS(formData.sus)} inputMode="numeric" onChange={e => setFormData(p => ({ ...p, sus: soDigitos(e.target.value).slice(0, 15) }))} className="h-12 pl-10 !bg-white border-slate-300 rounded-xl text-sm font-semibold text-slate-800 shadow-sm focus-visible:border-teal-500 focus-visible:ring-4 focus-visible:ring-teal-500/15" placeholder="000 0000 0000 0000" />
                    <Users className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  </div>
                </div>

                <div className="md:col-span-2 space-y-1">
                  <Label className="text-[13px] font-semibold text-slate-700 ml-0.5">Chave SISREG</Label>
                  <div className="relative">
                    <Input value={formData.chave_sisreg} onChange={e => setFormData(p => ({ ...p, chave_sisreg: e.target.value }))} className="h-12 pl-10 !bg-white border-slate-300 rounded-xl text-sm font-semibold text-slate-800 shadow-sm focus-visible:border-purple-500 focus-visible:ring-4 focus-visible:ring-purple-500/15" placeholder="APENAS NÚMEROS" />
                    <FileText className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  </div>
                </div>

                <div className="md:col-span-2 space-y-1">
                  <Label className="text-[13px] font-semibold text-slate-700 ml-0.5">UF</Label>
                  <Select value={formData.estado || "MA"} onValueChange={(uf) => setFormData(p => ({ ...p, estado: uf, municipio: "" }))}>
                    <SelectTrigger className="w-full !h-12 rounded-xl !bg-white border border-slate-300 shadow-sm text-xs font-bold text-slate-700">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="z-[300] max-h-72 min-w-[5rem]">
                      {estados.map(e => <SelectItem key={e.sigla} value={e.sigla}>{e.sigla}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>

                <div className="md:col-span-4 space-y-1">
                  <Label className="text-[13px] font-semibold text-slate-700 ml-0.5">Município</Label>
                  <ListaBusca
                    valor={formData.municipio}
                    opcoes={municipios}
                    onChange={(m) => setFormData(p => ({ ...p, municipio: m }))}
                    placeholder="Selecione o município"
                    buscaPlaceholder="Digite o nome..."
                    vazio="Nenhum município encontrado."
                    carregando={carregandoMunicipios}
                    className="!h-12 !bg-white !border-slate-300 !shadow-sm !text-slate-900 text-xs font-bold uppercase"
                    largura={380}
                  />
                </div>

                {/* Exames List - NEW INLINE WORKFLOW */}
                <div className="md:col-span-6 pt-4 space-y-6 border-t border-slate-100 mt-2">
                  <TituloSecao n={2} titulo="Exames" detalhe="Escolha o procedimento e a vaga disponível" />

                  {exams.map((exam, idx) => (
                    <div key={exam.id} className="space-y-6 animate-in fade-in slide-in-from-top-2 duration-500">
                      {/* Row Header: Procedure Selection & Inline Details if Selected */}
                      <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80">
                        <div className="flex flex-wrap items-end gap-4">
                          <div className="flex-1 min-w-[240px] space-y-1">
                            <Label className="text-[13px] font-semibold text-slate-700 ml-0.5">Procedimento {idx + 1}</Label>
                            <div className="relative group">
                              <select 
                                value={exam.procedure_name || ""} 
                                onChange={e => {
                                  const val = e.target.value
                                  updateExam(exam.id, 'procedure_name', val)
                                  updateExam(exam.id, 'isSlotSelected', false) // Reset selection if procedure changes
                                  setSelectedProcedureForVagas(val)
                                  setActiveExamId(exam.id)
                                }}
                                className="w-full h-12 bg-white border border-slate-300 px-4 rounded-xl text-xs font-semibold text-slate-800 uppercase outline-none focus:border-teal-500 focus:ring-4 focus:ring-teal-500/15 shadow-sm transition-all"
                              >
                                <option value="">SELECIONE UM PROCEDIMENTO...</option>
                                {dynamicProcedures.map(p => <option key={p} value={p}>{p}</option>)}
                              </select>
                              {exams.length > 1 && (
                                <button type="button" onClick={() => removeExam(exam.id)} className="absolute -right-2 -top-2 h-6 w-6 bg-white text-rose-400 hover:text-rose-600 rounded-full shadow-sm border border-slate-100 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              )}
                            </div>
                          </div>

                          {exam.isSlotSelected && (
                            <>
                              <div className="flex-1 min-w-[180px] space-y-1 animate-in zoom-in-95 duration-300">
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
                              <div className="w-[170px] space-y-1 animate-in zoom-in-95 duration-300">
                                <Label className="text-[13px] font-semibold text-slate-700 ml-0.5">Data</Label>
                                <Input type="date" value={exam.exam_date} onChange={e => updateExam(exam.id, 'exam_date', e.target.value)} className="h-12 !bg-white border-slate-300 rounded-xl text-sm font-semibold text-slate-800 shadow-sm focus-visible:border-teal-500 focus-visible:ring-4 focus-visible:ring-teal-500/15" />
                              </div>
                              <div className="w-[130px] space-y-1 animate-in zoom-in-95 duration-300">
                                <Label className="text-[13px] font-semibold text-slate-700 ml-0.5">Horário</Label>
                                <Input type="time" value={String(exam.exam_time || "").slice(0, 5)} onChange={e => updateExam(exam.id, 'exam_time', e.target.value)} className="h-12 !bg-white border-slate-300 rounded-xl text-sm font-semibold text-slate-800 shadow-sm focus-visible:border-teal-500 focus-visible:ring-4 focus-visible:ring-teal-500/15" />
                              </div>
                            </>
                          )}

                          {/* Pagination always visible if procedure selected */}
                          {exam.procedure_name && (
                            <div className="flex items-center gap-2">
                              <Button type="button" onClick={() => setCurrentVagasMonth(subMonths(currentVagasMonth, 1))} variant="ghost" className="h-12 w-12 p-0 rounded-xl bg-white border border-slate-300 shadow-sm">
                                <ChevronRight className="h-4 w-4 rotate-180 text-slate-400" />
                              </Button>
                              <div className="text-xs font-bold capitalize text-slate-700 bg-white border border-slate-300 px-4 h-12 flex items-center rounded-xl shadow-sm min-w-[130px] justify-center">
                                {format(currentVagasMonth, 'MMM yyyy', { locale: ptBR })}
                              </div>
                              <Button type="button" onClick={() => setCurrentVagasMonth(addMonths(currentVagasMonth, 1))} variant="ghost" className="h-12 w-12 p-0 rounded-xl bg-white border border-slate-300 shadow-sm">
                                <ChevronRight className="h-4 w-4 text-slate-400" />
                              </Button>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Slot Table - Only if procedure selected but slot NOT confirmed */}
                      {!exam.isSlotSelected && exam.procedure_name && (
                        <div className="space-y-3 animate-in fade-in slide-in-from-top-4 duration-500 pl-4 border-l-4 border-teal-500/20">
                          <div className="flex items-center justify-between px-2">
                            <Label className="text-xs font-bold text-teal-700 flex items-center gap-2">
                              <CalendarDays className="h-4 w-4" /> Escolha a data — {exam.procedure_name}
                            </Label>
                            {isLoadingSlots && <Loader2 className="h-4 w-4 animate-spin text-teal-500" />}
                          </div>
                          
                          <div className="max-h-[420px] overflow-y-auto grid sm:grid-cols-2 gap-3 pr-1">
                            {slotsWithBalances.length === 0 ? (
                              <div className="sm:col-span-2 bg-white border border-dashed border-slate-300 rounded-2xl py-12 text-center text-sm font-semibold text-slate-400">
                                Nenhuma vaga configurada para este período.
                              </div>
                            ) : (
                              slotsWithBalances.map((s, i) => {
                                const esgotado = s.balance <= 0
                                const pct = s.total > 0 ? Math.min(100, Math.round((s.occupied / s.total) * 100)) : 100
                                return (
                                  <button key={i} type="button" disabled={esgotado}
                                    onClick={() => { updateExam(exam.id, 'exam_date', s.dateStr); updateExam(exam.id, 'isSlotSelected', true) }}
                                    className={cn("group text-left flex items-center gap-4 p-4 rounded-2xl border transition-all", esgotado ? "bg-slate-50 border-slate-200 opacity-60 cursor-not-allowed" : "bg-white border-slate-200 hover:border-teal-400 hover:shadow-md hover:-translate-y-0.5")}>
                                    <div className={cn("h-14 w-14 rounded-xl grid place-items-center shrink-0 leading-none text-center", esgotado ? "bg-slate-200 text-slate-500" : "bg-teal-50 text-teal-700 group-hover:bg-teal-600 group-hover:text-white transition-colors")}>
                                      <span><b className="block text-xl font-bold">{format(s.date, "dd")}</b><span className="block text-[10px] font-bold uppercase mt-0.5">{format(s.date, "MMM", { locale: ptBR })}</span></span>
                                    </div>
                                    <div className="flex-1 min-w-0">
                                      <p className="text-sm font-bold text-slate-800 capitalize">{format(s.date, "EEEE", { locale: ptBR })}</p>
                                      <div className="mt-2 h-1.5 rounded-full bg-slate-100 overflow-hidden"><div className={cn("h-full rounded-full", esgotado ? "bg-rose-400" : pct >= 80 ? "bg-amber-400" : "bg-teal-500")} style={{ width: `${pct}%` }} /></div>
                                      <p className={cn("text-xs font-bold mt-1.5", esgotado ? "text-rose-600" : "text-slate-500")}>
                                        {esgotado ? "Esgotado" : <><span className="text-teal-700">{s.balance}</span> {s.balance === 1 ? "vaga livre" : "vagas livres"} <span className="text-slate-400 font-semibold">de {s.total}</span></>}
                                      </p>
                                    </div>
                                    {!esgotado && <ChevronRight className="h-5 w-5 text-slate-300 group-hover:text-teal-500 shrink-0" />}
                                  </button>
                                )
                              })
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}

                  <Button 
                    type="button" 
                    onClick={addExam} 
                    className="w-full h-12 border border-dashed border-slate-300 hover:border-teal-400 text-slate-500 hover:text-teal-600 bg-slate-50 hover:bg-teal-50 rounded-xl font-black uppercase text-[10px] tracking-widest transition-all gap-2"
                  >
                    <PlusCircle className="h-4 w-4" /> Adicionar Outro Exame
                  </Button>
                </div>
              </div>

              <div className="sticky bottom-0 -mx-6 lg:-mx-8 -mb-6 lg:-mb-8 px-6 lg:px-8 py-4 bg-white/95 backdrop-blur border-t border-slate-200 rounded-b-3xl flex justify-end z-10">
                <Button type="submit" disabled={isSubmitting} className="h-14 px-10 w-full sm:w-auto bg-teal-500 hover:bg-teal-600 text-white rounded-xl font-bold text-sm shadow-sm shadow-teal-500/25 gap-2 group">
                  {isSubmitting ? <Loader2 className="h-5 w-5 animate-spin" /> : <CheckCircle2 className="h-5 w-5 group-hover:scale-110 transition-transform" />}
                  Confirmar Agendamento
                </Button>
              </div>
            </form>
          </div>
        </div>

        {/* HOLO MODELS SIDE */}
        <div className="xl:col-span-4 flex flex-col gap-6">
          {/* LISTA DE AGENDADOS - RELOCATED TO SIDEBAR */}
          <div className="bg-white rounded-3xl border border-slate-200/70 shadow-sm overflow-hidden sticky top-4">
            <div className="p-5 bg-gradient-to-br from-slate-800 to-slate-700 text-white">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-lg font-bold flex items-center gap-2.5"><ClipboardList className="h-5 w-5 text-teal-300" /> Agenda do dia</h3>
                <span className="px-2.5 py-1 rounded-full bg-white/15 text-xs font-bold tabular-nums">{groupedAppointments.length} {groupedAppointments.length === 1 ? "paciente" : "pacientes"}</span>
              </div>
              <div className="mt-4 flex items-center gap-2">
                <button type="button" aria-label="Dia anterior" onClick={() => setSelectedAgendadoDate(format(addDays(parseISO(selectedAgendadoDate), -1), "yyyy-MM-dd"))} className="h-10 w-10 rounded-xl bg-white/10 hover:bg-white/20 grid place-items-center"><ChevronRight className="h-4 w-4 rotate-180" /></button>
                <label className="relative flex-1 h-10 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 flex items-center justify-center gap-2 cursor-pointer transition-colors">
                  <CalendarDays className="h-4 w-4 text-teal-300" />
                  <span className="text-sm font-bold tabular-nums">{(() => { try { return format(parseISO(selectedAgendadoDate), "dd/MM/yyyy") } catch { return "--/--/----" } })()}</span>
                  <input type="date" value={selectedAgendadoDate} onChange={e => e.target.value && setSelectedAgendadoDate(e.target.value)} onClick={e => (e.currentTarget as any).showPicker?.()} aria-label="Escolher data" className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
                </label>
                <button type="button" aria-label="Próximo dia" onClick={() => setSelectedAgendadoDate(format(addDays(parseISO(selectedAgendadoDate), 1), "yyyy-MM-dd"))} className="h-10 w-10 rounded-xl bg-white/10 hover:bg-white/20 grid place-items-center"><ChevronRight className="h-4 w-4" /></button>
              </div>
              <p className="mt-2 text-xs font-medium text-white/60 lowercase first-letter:uppercase text-center">{(() => { try { return format(parseISO(selectedAgendadoDate), "EEEE, dd 'de' MMMM", { locale: ptBR }) } catch { return "" } })()}</p>
            </div>

            <div className="p-4 space-y-3">
              <div className="relative group">
                <Input value={appointmentSearch} onChange={e => setAppointmentSearch(e.target.value)} className="bg-slate-50 border-slate-200 rounded-xl h-11 w-full pl-10 text-sm font-semibold text-slate-700 focus:bg-white focus:border-teal-400" placeholder="Localizar paciente…" />
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 group-focus-within:text-teal-500" />
              </div>

              <div className="flex flex-col gap-3 max-h-[900px] overflow-y-auto pr-1 no-scrollbar">
                {groupedAppointments.length === 0 ? (
                  <div className="py-12 text-center">
                    <CalendarDays className="h-9 w-9 text-slate-300 mx-auto" />
                    <p className="text-sm font-bold text-slate-500 mt-2">Nenhum agendamento</p>
                    <p className="text-xs text-slate-400 mt-0.5">para esta data</p>
                  </div>
                ) : (
                  groupedAppointments.map(group => (
                    <div key={group.id} className="bg-white hover:bg-slate-50 border border-slate-200 rounded-2xl p-4 transition-colors">
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-sm font-bold text-slate-800 uppercase leading-tight" title={group.patient_name}>{group.patient_name}</p>
                        <span className="shrink-0 inline-flex items-center gap-1 text-xs font-bold bg-orange-50 text-orange-600 border border-orange-100 px-2 py-0.5 rounded-lg tabular-nums"><Clock className="h-3 w-3" />{String(group.exam_time || "").slice(0, 5)}</span>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                        {group.all_procedures.map((p: any) => (
                          <span key={p.id} className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase text-teal-700 bg-teal-50 border border-teal-100 rounded-lg px-2 py-1">
                            {p.procedure_name}{p.exam_time && String(p.exam_time).slice(0, 5) !== String(group.exam_time || "").slice(0, 5) ? <span className="text-teal-500/70 font-semibold">· {String(p.exam_time).slice(0, 5)}</span> : null}
                          </span>
                        ))}
                      </div>
                      <div className="flex items-center justify-end gap-1 pt-3 mt-3 border-t border-slate-100">
                        <Button size="sm" variant="ghost" onClick={() => printAppointment(group)} className="h-8 px-2.5 rounded-lg text-xs font-bold text-slate-500 hover:bg-teal-50 hover:text-teal-700 gap-1.5"><Printer className="h-3.5 w-3.5" /> Imprimir</Button>
                        <Button size="sm" variant="ghost"
                          onClick={async () => {
                            if (group.all_procedures.length > 1) {
                              if (await confirmar(`Deseja cancelar TODOS os exames de ${group.patient_name}?`)) {
                                group.all_procedures.forEach((p: any) => cancelAppointment(p.id, group.patient_name))
                              }
                            } else {
                              cancelAppointment(group.id, group.patient_name)
                            }
                          }}
                          className="h-8 px-2.5 rounded-lg text-xs font-bold text-slate-500 hover:bg-rose-50 hover:text-rose-600 gap-1.5"><Trash2 className="h-3.5 w-3.5" /> Cancelar</Button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>



      <style jsx>{`
        @keyframes scan {
          0% { top: 10%; opacity: 0; }
          10% { opacity: 1; }
          90% { opacity: 1; }
          100% { top: 90%; opacity: 0; }
        }
        .animate-scan {
          animation: scan 3s linear infinite;
        }
      `}</style>

      <ExamManagerModal isOpen={isManagerOpen} onOpenChange={setIsManagerOpen} onUpdate={loadConfig} />
    </div>
  )
}

function TituloSecao({ n, titulo, detalhe }: { n: number; titulo: string; detalhe?: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="h-7 w-7 rounded-full bg-teal-600 text-white grid place-items-center text-xs font-bold shrink-0">{n}</span>
      <div className="min-w-0">
        <h3 className="text-sm font-bold text-slate-800 leading-tight">{titulo}</h3>
        {detalhe && <p className="text-[11px] text-slate-400 font-medium">{detalhe}</p>}
      </div>
    </div>
  )
}
