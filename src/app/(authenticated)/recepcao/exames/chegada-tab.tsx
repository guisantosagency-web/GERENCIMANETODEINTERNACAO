"use client"

import { Cartao, Pilula, BuscaPilula, LISTA_NO_CARTAO } from "./blocos"
import { useState, useEffect, useMemo, useRef } from "react"
import { ehPacienteTeste, semPacienteTeste } from "@/lib/paciente-teste"
import { maskCNS, soDigitos } from "@/lib/mascaras"
import { createBrowserClient } from "@supabase/ssr"
import { 
  Loader2,
  Search, ChevronRight, X,
  CheckSquare, Check, Plus, Trash2, AlertTriangle, ChevronLeft
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet"
import { format, parseISO, differenceInYears, addDays } from "date-fns"
import { ptBR } from "date-fns/locale"
import { searchMasterPatients, upsertMasterPatient } from "@/lib/patient-search"
import { useAuth } from "@/lib/auth-context"

import { avisar } from "@/lib/feedback"
import { cn } from "@/lib/utils"
import { FOCO } from "@/components/central-dashboards/ui"
import { CabecalhoPagina, ICONES, POPUP } from "@/components/pagina"
import { Listagem, BotaoOcupado } from "@/components/listagem"
const CAMPO = "h-10 bg-card border-input rounded-lg text-sm text-foreground"
const ROTULO = "text-sm font-medium text-secondary-foreground"
const BOTAO_ICONE = cn("h-10 w-10 shrink-0 grid place-items-center rounded-full border border-input bg-card hover:bg-muted disabled:opacity-60 transition-colors duration-150", FOCO)
const SELECT = cn("h-10 w-full min-w-0 bg-card border border-input rounded-lg px-3 text-sm text-foreground", FOCO)
const chip = (ativo: boolean) => cn("min-h-9 py-1 px-3 rounded-lg border text-sm inline-flex items-center gap-2 text-left transition-colors duration-150", FOCO, ativo ? "bg-brand-soft border-primary text-brand-strong font-semibold" : "bg-card border-input text-secondary-foreground hover:bg-muted")
// ---------- Types ----------
type ExamItem = { id: string; procedure_name: string; exam_type: string }

export default function ChegadaTab() {
  const [loading, setLoading] = useState(true)
  const [isLoading, setIsLoading] = useState(false)
  const [appointments, setAppointments] = useState<any[]>([])
  const [selectedAppt, setSelectedAppt] = useState<any>(null)
  const [confirmedIds, setConfirmedIds] = useState<string[]>([])
  const [origins, setOrigins] = useState<any[]>([])
  const [dynamicProcedures, setDynamicProcedures] = useState<string[]>([])
  const [dynamicTypes, setDynamicTypes] = useState<Record<string, string[]>>({})
  const [searchTerm, setSearchTerm] = useState("")
  const [selectedDate, setSelectedDate] = useState(format(new Date(), 'yyyy-MM-dd'))
  const [chegaram, setChegaram] = useState(0)          // pacientes do dia que já passaram pela recepção
  const [filtroProc, setFiltroProc] = useState<string | null>(null)

  const [erroCarga, setErroCarga] = useState(false)
  const [tentouChegada, setTentouChegada] = useState(false)
  const [tentouEncaixe, setTentouEncaixe] = useState(false)
  const [buscando, setBuscando] = useState(false)

  // Encaixe state
  const [showEncaixe, setShowEncaixe] = useState(false)
  const [encaixeSearch, setEncaixeSearch] = useState("")
  const [encaixeResults, setEncaixeResults] = useState<any[]>([])
  const [encaixeForm, setEncaixeForm] = useState({
    patient_name: "",
    cpf: "",
    sus: "",
    birth_date: "",
    priority: "Sem Prioridade",
    origin_id: "",
    chave_sisreg: "",
    new_origin_name: ""
  })
  const [encaixeExams, setEncaixeExams] = useState<ExamItem[]>([{ id: "1", procedure_name: "", exam_type: "" }])
  const [slotWarnings, setSlotWarnings] = useState<Record<string, string>>({})
  const [isSubmittingEncaixe, setIsSubmittingEncaixe] = useState(false)
  const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  const cadastroEscolhido = useRef(false)

  // Arrival protocol state
  const [formData, setFormData] = useState<any>({
    patient_name: "",
    birth_date: "",
    cpf: "",
    sus: "",
    state: "MA",
    city: "",
    origin_id: "",
    new_origin_name: "",
    clave_sisreg: "",
    priority: "Sem Prioridade",
    is_encaixe: false
  })

  const { user } = useAuth()
  const supabase = useMemo(() => createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  ), [])

  useEffect(() => {
    setAppointments([])
    setChegaram(0)
    loadData()
    loadConfig()
  }, [selectedDate])

  async function loadConfig() {
    const { data: oData } = await supabase.from("exam_origins").select("*").order("name")
    setOrigins(oData || [])
    const { data: pData } = await supabase.from("exam_procedures_list").select("name")
    const { data: tData } = await supabase.from("exam_types_list").select("name, procedure_name")
    const procedures = (pData || []).map(p => p.name)
    setDynamicProcedures(procedures)
    const typeMap = (tData || []).reduce((acc: any, curr: any) => {
      if (!acc[curr.procedure_name]) acc[curr.procedure_name] = []
      acc[curr.procedure_name].push(curr.name)
      return acc
    }, {})
    setDynamicTypes(typeMap)
    setEncaixeExams([{ id: "1", procedure_name: "", exam_type: "" }])
  }

  async function loadData() {
    try {
      setLoading(true)
      setErroCarga(false)
      const { data: appts, error } = await supabase
        .from("exam_appointments")
        .select("*")
        .eq("status", "agendado")
        .eq("exam_date", selectedDate)
        .order("exam_time")

      const grouped = (appts || []).reduce((acc: any[], curr: any) => {
        const key = `${curr.patient_name}-${curr.exam_time}`
        let exists = acc.find(a => `${a.patient_name}-${a.exam_time}` === key)
        if (!exists) {
          exists = { ...curr, ids: [curr.id], raw_appointments: [curr] }
          acc.push(exists)
        } else {
          exists.ids.push(curr.id)
          exists.raw_appointments.push(curr)
        }
        return acc
      }, [])

      setAppointments(grouped)
      if (error) setErroCarga(true)

      const { data: jaChegaram } = await supabase
        .from("exam_appointments")
        .select("patient_name, cpf")
        .eq("exam_date", selectedDate)
        .in("status", ["presente", "realizando", "finalizado"])
      setChegaram(new Set(semPacienteTeste(jaChegaram || []).map((r: any) => r.patient_name)).size)
    } catch (err) {
      console.error(err)
      setErroCarga(true)
    } finally {
      setLoading(false)
    }
  }

  const maskCPF = (v: string) => {
    v = v.replace(/\D/g, "")
    if (v.length > 11) v = v.substring(0, 11)
    return v.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4")
  }

  const handleSelectAppt = (appt: any) => {
    setSelectedAppt(appt)
    setTentouChegada(false)
    setConfirmedIds(appt.ids || [])
    setFormData({
      patient_name: appt.patient_name,
      birth_date: appt.birth_date || "",
      cpf: maskCPF(appt.cpf || ""),
      sus: appt.sus || "",
      state: appt.estado || "MA",
      city: appt.municipio || "",
      origin_id: appt.origin_id || "",
      clave_sisreg: appt.chave_sisreg || "",
      priority: appt.priority || "Sem Prioridade",
      is_encaixe: false,
      new_origin_name: ""
    })
  }

  // Determine if selected origin is SISREG
  const isProtocoloSisreg = useMemo(() => {
    if (!formData.origin_id) return false
    const origin = origins.find(o => o.id === formData.origin_id)
    return origin?.name?.toUpperCase().includes("SISREG") || false
  }, [formData.origin_id, origins])

  const isEncaixeSisreg = useMemo(() => {
    if (!encaixeForm.origin_id) return false
    const origin = origins.find(o => o.id === encaixeForm.origin_id)
    return origin?.name?.toUpperCase().includes("SISREG") || false
  }, [encaixeForm.origin_id, origins])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    // Validações exibidas junto aos campos
    if (isLoading) return
    setTentouChegada(true)
    if (confirmedIds.length === 0) return
    if (isProtocoloSisreg && !formData.clave_sisreg.trim()) return
    if (formData.origin_id === "NOVO" && !formData.new_origin_name.trim()) return
    setIsLoading(true)
    try {
      let finalOriginId = formData.origin_id
      if (finalOriginId === "NOVO") {
        const { data: newO, error: oErr } = await supabase.from("exam_origins").insert([{ name: formData.new_origin_name.toUpperCase() }]).select().single()
        if (oErr) throw oErr
        finalOriginId = newO.id
      }

      const cleanCPF = formData.cpf.replace(/\D/g, "")
      const { error: erroChegada } = await supabase.from("exam_appointments").update({
        status: 'presente',
        arrival_time: new Date().toISOString(),
        origin_id: finalOriginId,
        priority: formData.priority,
        chave_sisreg: formData.clave_sisreg,
        birth_date: formData.birth_date,
        cpf: cleanCPF || undefined,
        sus: formData.sus || undefined
      }).in("id", confirmedIds)

      await upsertMasterPatient({
        full_name: selectedAppt.patient_name,
        cpf: cleanCPF || undefined,
        sus: formData.sus || selectedAppt.sus,
        data_nascimento: formData.birth_date,
        municipio: formData.city,
        estado: formData.state,
        origem_cadastro: 'reception_arrival'
      })

      if (erroChegada) { avisar("Erro ao confirmar a chegada.", "erro"); return }
      setSelectedAppt(null)
      loadData()
      avisar(`Chegada de ${selectedAppt.patient_name} confirmada!`, "sucesso")
    } catch (err) {
      console.error(err)
      avisar("Erro ao confirmar")
    } finally {
      setIsLoading(false)
    }
  }

  const handleEncaixeSearch = async (val: string) => {
    setEncaixeSearch(val)
    const limpar = cadastroEscolhido.current
    cadastroEscolhido.current = false
    setEncaixeForm(prev => ({ ...prev, patient_name: val, ...(limpar ? { cpf: "", sus: "", birth_date: "" } : {}) }))
    
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current)

    if (val.length < 3) { setEncaixeResults([]); return }

    searchTimeoutRef.current = setTimeout(async () => {
      setBuscando(true)
      try {
        const results = await searchMasterPatients(val)
        setEncaixeResults(results)
      } catch { } finally { setBuscando(false) }
    }, 400)
  }

  const handleEncaixeSelectPatient = (p: any) => {
    cadastroEscolhido.current = true
    setEncaixeForm(prev => ({
      ...prev,
      patient_name: (p.full_name || p.paciente || "").toUpperCase(),
      cpf: maskCPF(p.cpf || ""),
      sus: p.sus || "",
      birth_date: p.data_nascimento || ""
    }))
    setEncaixeResults([])
    setEncaixeSearch("")
  }

  // Check slot availability for a given procedure
  const checkSlot = async (examId: string, procedureName: string) => {
    if (!procedureName) return
    try {
      const { data } = await supabase
        .from("exam_slots")
        .select("total_slots")
        .eq("exam_date", selectedDate)
        .eq("procedure_name", procedureName)
        .single()

      if (data) {
        const { count } = await supabase
          .from("exam_appointments")
          .select("id", { count: "exact", head: true })
          .eq("exam_date", selectedDate)
          .eq("procedure_name", procedureName)
          .neq("status", "cancelado")
          .eq("is_encaixe", false).or("exam_type.is.null,exam_type.neq.SISREG")
        
        const used = count || 0
        const available = data.total_slots - used
        setSlotWarnings(prev => ({
          ...prev,
          [examId]: available <= 0 
            ? `Vagas esgotadas (${data.total_slots}/${data.total_slots})` 
            : available <= 2 
              ? `Atenção: apenas ${available} vaga(s)` 
              : ""
        }))
      } else {
        setSlotWarnings(prev => ({ ...prev, [examId]: "" }))
      }
    } catch {
      setSlotWarnings(prev => ({ ...prev, [examId]: "" }))
    }
  }

  const addEncaixeExam = () => {
    const newId = Date.now().toString()
    setEncaixeExams(prev => [...prev, { id: newId, procedure_name: "", exam_type: "" }])
  }

  const removeEncaixeExam = (id: string) => {
    if (encaixeExams.length <= 1) return
    setEncaixeExams(prev => prev.filter(e => e.id !== id))
    setSlotWarnings(prev => { const n = { ...prev }; delete n[id]; return n })
  }

  const updateEncaixeExam = (id: string, field: string, value: string) => {
    setEncaixeExams(prev => prev.map(e => {
      if (e.id !== id) return e
      const updated = { ...e, [field]: value }
      if (field === "procedure_name") {
        updated.exam_type = dynamicTypes[value]?.[0] || ""
        checkSlot(id, value)
      }
      return updated
    }))
  }

  const handleSubmitEncaixe = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isSubmittingEncaixe) return
    setTentouEncaixe(true)
    setTimeout(() => document.querySelector<HTMLElement>('#encaixe-form [aria-invalid="true"]')?.focus(), 0)
    if (!encaixeForm.patient_name.trim() || encaixeExams.some(x => !x.procedure_name)) return
    if (isEncaixeSisreg && !encaixeForm.chave_sisreg.trim()) return
    if (encaixeForm.origin_id === "NOVO" && !encaixeForm.new_origin_name.trim()) return
    setIsSubmittingEncaixe(true)
    try {
      let finalOriginId = encaixeForm.origin_id
      if (finalOriginId === "NOVO") {
        const { data: newO, error: oErr } = await supabase.from("exam_origins").insert([{ name: encaixeForm.new_origin_name.toUpperCase() }]).select().single()
        if (oErr) throw oErr
        finalOriginId = newO.id
      }

      const cleanCPF = encaixeForm.cpf.replace(/\D/g, "")
      const userName = user?.name || "RECEPÇÃO"
      const inserts = encaixeExams.map(exam => ({
        patient_name: encaixeForm.patient_name.toUpperCase(),
        cpf: cleanCPF,
        sus: encaixeForm.sus,
        exam_date: selectedDate,
        exam_time: format(new Date(), 'HH:mm'),
        procedure_name: exam.procedure_name,
        exam_type: exam.exam_type,
        status: 'presente',
        arrival_time: new Date().toISOString(),
        origin_id: finalOriginId || null,
        chave_sisreg: encaixeForm.chave_sisreg,
        priority: encaixeForm.priority,
        birth_date: encaixeForm.birth_date,
        is_encaixe: true,
        receptionist_name: userName
      }))

      let { error } = await supabase.from("exam_appointments").insert(inserts)
      // Banco sem a coluna is_encaixe (script 018 ainda não rodado): grava mesmo assim, sem a marca
      if (error && (error.code === "PGRST204" || /is_encaixe/.test(error.message))) {
        ;({ error } = await supabase.from("exam_appointments").insert(inserts.map(({ is_encaixe, ...resto }) => resto)))
      }
      if (error) throw error

      await upsertMasterPatient({
        full_name: encaixeForm.patient_name.toUpperCase(),
        cpf: cleanCPF || undefined,
        sus: encaixeForm.sus || undefined,
        origem_cadastro: 'reception_arrival'
      })

      setShowEncaixe(false)
      cadastroEscolhido.current = false
      setEncaixeForm({ patient_name: "", cpf: "", sus: "", birth_date: "", priority: "Sem Prioridade", origin_id: "", chave_sisreg: "", new_origin_name: "" })
      setEncaixeExams([{ id: "1", procedure_name: "", exam_type: "" }])
      setSlotWarnings({})
      setTentouEncaixe(false)
      loadData()
      avisar(`Encaixe registrado: ${inserts.length} procedimento(s).`)
    } catch (err) {
      console.error(err)
      avisar("Erro ao registrar encaixe")
    } finally {
      setIsSubmittingEncaixe(false)
    }
  }

  const filteredAppointments = useMemo(() => {
    const s = searchTerm.toLowerCase()
    return appointments.filter(a =>
      (!filtroProc || (a.raw_appointments || []).some((r: any) => r.procedure_name === filtroProc)) &&
      (!searchTerm ||
        a.patient_name.toLowerCase().includes(s) ||
        (a.cpf && a.cpf.includes(searchTerm)) ||
        (a.sus && a.sus.includes(searchTerm)))
    )
  }, [appointments, searchTerm, filtroProc])

  // Exames do dia, para filtrar a lista por procedimento (conta pacientes)
  const procsDoDia = useMemo(() => {
    const m = new Map<string, number>()
    appointments.forEach(a => {
      new Set((a.raw_appointments || []).map((r: any) => r.procedure_name)).forEach((n: any) => m.set(n, (m.get(n) || 0) + 1))
    })
    return [...m.entries()].sort((a, b) => b[1] - a[1])
  }, [appointments])

  const irDia = (n: number) => setSelectedDate(format(addDays(parseISO(selectedDate), n), 'yyyy-MM-dd'))

  const calculatedAge = formData.birth_date ? differenceInYears(new Date(), parseISO(formData.birth_date)) : "--"

  const aguardando = appointments.filter(a => !ehPacienteTeste(a.patient_name, a.cpf)).length
  const proximo = filteredAppointments[0]

  return (
    <div className="space-y-4 animate-in fade-in duration-150">
      <CabecalhoPagina
        icon={ICONES.chegada}
        titulo="Recepção / Chegada"
        descricao={<span className="block first-letter:uppercase">{format(parseISO(selectedDate), "EEEE, dd 'de' MMMM", { locale: ptBR })}</span>}
        meio={
          <div className="flex flex-wrap items-center gap-2 xl:justify-end">
            {proximo && (
              <div className="min-w-0 flex-1 basis-64 max-w-md flex items-center gap-3 rounded-full bg-brand-strong text-white py-1 pl-4 pr-1">
                <span className="text-lg font-semibold tabular-nums">{String(proximo.exam_time || "--:--").slice(0, 5)}</span>
                <span className="min-w-0 flex-1" title={`${proximo.patient_name} — ${proximo.raw_appointments.map((r: any) => r.procedure_name).join(", ")}`}>
                  <span className="block truncate text-sm font-semibold leading-tight">{proximo.patient_name}</span>
                  <span className="block truncate text-xs text-white/85">Próximo · {proximo.raw_appointments.map((r: any) => r.procedure_name).join(", ")}</span>
                </span>
                <button type="button" onClick={() => handleSelectAppt(proximo)} aria-label={`Registrar chegada de ${proximo.patient_name}`} title="Registrar chegada" className={cn("h-10 w-10 shrink-0 grid place-items-center rounded-full bg-white text-primary", FOCO)}>
                  <ICONES.chegada aria-hidden className="h-5 w-5" />
                </button>
              </div>
            )}
            {[
              { rotulo: "Aguardando", valor: loading && !appointments.length ? "..." : aguardando, detalhe: "ainda não passaram pela recepção" },
              { rotulo: "Chegaram", valor: chegaram, detalhe: "recepção concluída" },
              { rotulo: "Total", valor: aguardando + chegaram, detalhe: "pacientes agendados no dia" },
            ].map(n => (
              <span key={n.rotulo} title={n.detalhe} className="h-10 inline-flex items-center gap-2 rounded-full border border-border/60 bg-card px-3 text-sm text-muted-foreground">
                <b className="text-lg font-semibold tabular-nums text-foreground">{n.valor}</b>{n.rotulo}
              </span>
            ))}
          </div>
        }
        acoes={
          <Button onClick={() => setShowEncaixe(true)} className="h-10 gap-2">
            <Plus className="h-4 w-4" />
            Encaixe
          </Button>
        }
      />

      {/* LISTA DE PACIENTES, por horário: data, busca e exames no cabeçalho */}
      <Cartao icon={ICONES.fila} titulo="Aguardando chegada"
        acoes={<>
          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={() => irDia(-1)} aria-label="Dia anterior" className={BOTAO_ICONE}><ChevronLeft aria-hidden className="h-4 w-4" /></button>
            <input type="date" aria-label="Data" value={selectedDate} onChange={e => e.target.value && setSelectedDate(e.target.value)} className={cn("h-10 bg-card border border-input rounded-full px-3 text-sm text-foreground", FOCO)} />
            <button type="button" onClick={() => irDia(1)} aria-label="Próximo dia" className={BOTAO_ICONE}><ChevronRight aria-hidden className="h-4 w-4" /></button>
            <Button type="button" variant="outline" onClick={() => setSelectedDate(format(new Date(), 'yyyy-MM-dd'))} className="h-10">Hoje</Button>
          </div>
          <BuscaPilula rotulo="Buscar paciente" placeholder="Nome, CPF ou cartão SUS" valor={searchTerm} onChange={setSearchTerm} className="md:max-w-xs" />
        </>}
        filtros={procsDoDia.length > 1 ? <>
          <Pilula ativa={!filtroProc} onClick={() => setFiltroProc(null)}>Todos os exames <span className="tabular-nums">{appointments.length}</span></Pilula>
          {procsDoDia.map(([nome, n]) => (
            <Pilula key={nome} ativa={filtroProc === nome} onClick={() => setFiltroProc(filtroProc === nome ? null : nome)}>{nome} <span className="tabular-nums">{n}</span></Pilula>
          ))}
        </> : undefined}>
          <Listagem<any>
            className={LISTA_NO_CARTAO}
            rotulo="Pacientes aguardando chegada"
            itens={filteredAppointments}
            chave={a => `${a.patient_name}-${a.exam_time}`}
            nome={a => a.patient_name}
            meta={a => [a.birth_date && `${differenceInYears(new Date(), parseISO(a.birth_date))} anos`, a.municipio].filter(Boolean).join(" · ")}
            ordenarPorNome
            colunas={[
              { id: "horario", titulo: "Horário", valor: a => String(a.exam_time || "--:--").slice(0, 5), celula: a => <span className="text-base font-semibold">{String(a.exam_time || "--:--").slice(0, 5)}</span> },
              { id: "exames", titulo: "Exames", className: "col-span-2", celula: a => (
                <span className="flex flex-wrap gap-1.5">
                  {a.raw_appointments.map((r: any) => (
                    <span key={r.id} className="px-2 py-0.5 rounded-md bg-muted text-xs font-medium text-secondary-foreground">
                      {r.procedure_name}{r.exam_type ? <span className="text-muted-foreground"> · {r.exam_type}</span> : null}
                    </span>
                  ))}
                </span>
              ) },
            ]}
            status={a => a.priority && a.priority !== "Sem Prioridade" ? { rotulo: a.priority, tom: "atencao" } : { rotulo: "Agendado", tom: "info" }}
            acoesExtras={a => (
              <Button type="button" variant="outline" size="sm" onClick={() => handleSelectAppt(a)} aria-label={`Registrar chegada de ${a.patient_name}`} className="h-11 gap-1.5 @2xl:h-9">
                Registrar chegada <ChevronRight aria-hidden className="h-3.5 w-3.5" />
              </Button>
            )}
            onAbrir={handleSelectAppt}
            selecionado={selectedAppt ? `${selectedAppt.patient_name}-${selectedAppt.exam_time}` : null}
            porPagina={25}
            chaveFiltro={`${selectedDate}|${searchTerm}|${filtroProc}`}
            carregando={loading}
            erro={erroCarga}
            onTentarNovamente={loadData}
            vazio={{
              icon: ICONES.horario,
              titulo: appointments.length > 0 ? "Nenhum paciente neste filtro" : chegaram > 0 ? "Todos os pacientes do dia já chegaram" : "Nenhum agendamento para esta data",
              filtros: appointments.length > 0 ? [...(filtroProc ? [`Exame: ${filtroProc}`] : []), ...(searchTerm ? [`Busca: ${searchTerm}`] : [])] : [],
              acao: appointments.length > 0 ? { rotulo: "Limpar filtros", onClick: () => { setFiltroProc(null); setSearchTerm("") } } : undefined,
            }}
          />
      </Cartao>

      {/* ============ PROTOCOLO DE ENTRADA ============ */}
      <Sheet open={!!selectedAppt} onOpenChange={open => !open && !isLoading && setSelectedAppt(null)}>
        <SheetContent side="right" className={POPUP}>
          <SheetTitle className="sr-only">Protocolo de entrada</SheetTitle>
          <SheetDescription className="sr-only">Detalhes do paciente na fila de exames</SheetDescription>
          <div className="py-3 border-b shrink-0 flex items-center gap-4">
            <div className="min-w-0">
              <h3 className="flex items-center gap-2 text-xl font-semibold text-foreground"><CheckSquare aria-hidden className="h-5 w-5 text-muted-foreground" />Protocolo de entrada</h3>
              <p className="text-sm text-muted-foreground mt-0.5 break-words">{selectedAppt?.patient_name}</p>
            </div>
          </div>

          <div className="min-h-0 overflow-y-auto py-3">
            <form id="arrival-form" noValidate onSubmit={handleSubmit} className="space-y-3 rounded-2xl border border-border/60 bg-card p-4">
              <section className="space-y-2">
              {/* Exames confirmados */}
              <div className="space-y-2">
                <h4 className="text-base font-semibold text-foreground">Exames confirmados</h4>
                {(selectedAppt?.raw_appointments || []).map((exam: any) => {
                  const isConfirmed = confirmedIds.includes(exam.id)
                  return (
                    <button
                      key={exam.id}
                      type="button"
                      aria-pressed={isConfirmed}
                      onClick={() => setConfirmedIds(prev => prev.includes(exam.id) ? prev.filter(i => i !== exam.id) : [...prev, exam.id])}
                      className={cn("w-full flex items-center justify-between gap-3 p-3 rounded-lg border transition-colors duration-150 text-left", FOCO, isConfirmed ? "bg-brand-soft border-primary" : "bg-card border-input hover:bg-muted")}
                    >
                      <div className="flex flex-col min-w-0">
                        <span className="text-sm font-semibold text-foreground">{exam.procedure_name}</span>
                        <span className="text-xs text-muted-foreground">{exam.exam_type}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 text-xs text-secondary-foreground">
                        {isConfirmed ? "Confirmado" : "Fora"}
                        <span aria-hidden className={cn("h-5 w-5 rounded border flex items-center justify-center", isConfirmed ? "bg-primary border-primary text-primary-foreground" : "border-input")}>
                          {isConfirmed && <Check className="h-3 w-3" />}
                        </span>
                      </div>
                    </button>
                  )
                })}
                {confirmedIds.length === 0 && <p role="alert" className="text-sm font-medium text-destructive">Marque ao menos um exame para confirmar a chegada.</p>}
              </div>
              </section>

              <section className="space-y-2 border-t pt-3">
              <h4 className="text-base font-semibold text-foreground">Paciente</h4>
              {/* CPF + CNS */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className={ROTULO}>CPF <span className="font-normal text-muted-foreground">(opcional)</span></Label>
                  <Input
                    value={formData.cpf}
                    onChange={e => setFormData((p: any) => ({ ...p, cpf: maskCPF(e.target.value) }))}
                    placeholder="000.000.000-00"
                    className={cn(CAMPO, "tabular-nums")}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className={ROTULO}>CNS / SUS <span className="font-normal text-muted-foreground">(opcional)</span></Label>
                  <Input
                    value={maskCNS(formData.sus)}
                    inputMode="numeric"
                    onChange={e => setFormData((p: any) => ({ ...p, sus: soDigitos(e.target.value).slice(0, 15) }))}
                    placeholder="000 0000 0000 0000"
                    className={cn(CAMPO, "tabular-nums")}
                  />
                </div>
              </div>
              {/* Dados do paciente */}
              <div className="grid grid-cols-[2fr_1fr] gap-3">
                <div className="space-y-1.5">
                  <Label className={ROTULO}>Nascimento</Label>
                  <Input type="date" value={formData.birth_date} onChange={e => setFormData((p: any) => ({ ...p, birth_date: e.target.value }))} className={CAMPO} />
                </div>
                <div className="space-y-1.5">
                  <Label className={ROTULO}>Idade</Label>
                  <div className="h-10 bg-muted rounded-lg flex items-center justify-center text-sm font-semibold text-foreground">{calculatedAge} anos</div>
                </div>
              </div>
              </section>

              <section className="space-y-2 border-t pt-3">
              <h4 className="text-base font-semibold text-foreground">Encaminhamento</h4>
              <div className="grid sm:grid-cols-3 gap-3 items-start">
              {/* Prioridade */}
              <div className="space-y-1.5">
                <Label className={ROTULO}>Prioridade</Label>
                <select value={formData.priority} onChange={e => setFormData((p: any) => ({ ...p, priority: e.target.value }))} className={SELECT}>
                  <option value="Sem Prioridade">Normal</option>
                  <option value="Idoso (60+)">Idoso 60+</option>
                  <option value="Gestante">Gestante</option>
                  <option value="Prioritário">Prioritário</option>
                </select>
              </div>
              <div className="space-y-2">
              {/* Unidade de Origem */}
              <div className="space-y-1.5">
                <Label className={ROTULO}>Unidade de origem</Label>
                <select value={formData.origin_id} onChange={e => setFormData((p: any) => ({ ...p, origin_id: e.target.value }))} className={SELECT}>
                  <option value="">Selecionar...</option>
                  {origins.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
                  <option value="NOVO">+ Cadastrar nova</option>
                </select>
              </div>
              {formData.origin_id === "NOVO" && (
                <div className="space-y-1.5">
                  <Label className={ROTULO}>Nome da nova unidade</Label>
                  <Input aria-invalid={tentouChegada && !formData.new_origin_name.trim()} placeholder="Nome da unidade..." value={formData.new_origin_name} onChange={e => setFormData((p: any) => ({ ...p, new_origin_name: e.target.value.toUpperCase() }))} className={CAMPO} />
                  {tentouChegada && !formData.new_origin_name.trim() && <p role="alert" className="text-sm font-medium text-destructive">Informe o nome da unidade.</p>}
                </div>
              )}
              </div>
              {/* Chave SISREG — obrigatória só se origem for SISREG */}
              <div className="space-y-1.5">
                <Label className={ROTULO}>
                  Chave SISREG {isProtocoloSisreg ? <span className="text-destructive">*obrigatória</span> : <span className="font-normal text-muted-foreground">(opcional)</span>}
                </Label>
                <Input
                  value={formData.clave_sisreg}
                  onChange={e => setFormData((p: any) => ({ ...p, clave_sisreg: e.target.value }))}
                  required={isProtocoloSisreg}
                  placeholder={isProtocoloSisreg ? "Obrigatório, apenas números" : "Apenas números..."}
                  aria-invalid={tentouChegada && isProtocoloSisreg && !formData.clave_sisreg.trim()}
                  className={CAMPO}
                />
                {tentouChegada && isProtocoloSisreg && !formData.clave_sisreg.trim() && <p role="alert" className="text-sm font-medium text-destructive">Chave SISREG é obrigatória quando a unidade de origem é SISREG.</p>}
              </div>
              </div>
              </section>
            </form>
          </div>

          <div className="pb-3 shrink-0 flex flex-wrap justify-end gap-2">
            <SheetClose asChild><Button type="button" variant="outline" className="h-10">Cancelar</Button></SheetClose>
            <BotaoOcupado form="arrival-form" type="submit" ocupado={isLoading} textoOcupado="Confirmando..." className="h-10 min-w-64">
              Confirmar recebimento
            </BotaoOcupado>
          </div>
        </SheetContent>
      </Sheet>

      {/* ============ ENCAIXE ============ */}
      <Sheet open={showEncaixe} onOpenChange={open => !isSubmittingEncaixe && setShowEncaixe(open)}>
        <SheetContent side="right" className={POPUP}>
          <SheetTitle className="sr-only">Registrar encaixe</SheetTitle>
          <SheetDescription className="sr-only">Registro de chegada na fila de exames</SheetDescription>
          <div className="py-3 border-b shrink-0 flex items-center gap-4">
            <div className="min-w-0">
              <h3 className="flex items-center gap-2 text-xl font-semibold text-foreground"><Plus aria-hidden className="h-5 w-5 text-muted-foreground" />Registrar encaixe</h3>
              <p className="text-sm text-muted-foreground mt-0.5">Paciente fora de horário · {String(selectedDate).split("-").reverse().join("/")}</p>
            </div>
          </div>

          <div className="min-h-0 overflow-y-auto py-3">
            <form id="encaixe-form" noValidate onSubmit={handleSubmitEncaixe} className="space-y-3 rounded-2xl border border-border/60 bg-card p-4">
              <section className="space-y-2">
              <h4 className="text-base font-semibold text-foreground">Paciente</h4>
              {/* Busca do paciente */}
              <div className="space-y-1.5 relative">
                <Label className={ROTULO}>Nome do paciente <span className="text-destructive">*</span></Label>
                <div className="relative">
                  <Search aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    required
                    autoComplete="off"
                    placeholder="Buscar ou digitar nome..."
                    value={encaixeForm.patient_name}
                    onChange={e => handleEncaixeSearch(e.target.value)}
                    aria-invalid={tentouEncaixe && !encaixeForm.patient_name.trim()}
                    className={cn(CAMPO, "pl-10 pr-9")}
                  />
                  {buscando && <Loader2 aria-label="Buscando cadastro" className="absolute right-3 top-3 h-4 w-4 animate-spin text-muted-foreground" />}
                </div>
                {tentouEncaixe && !encaixeForm.patient_name.trim() && <p role="alert" className="text-sm font-medium text-destructive">Informe o nome do paciente.</p>}
                {encaixeResults.length > 0 && (
                  <div className="absolute z-50 w-full bg-popover border rounded-lg shadow-md overflow-hidden mt-1">
                    <div className="max-h-48 overflow-y-auto divide-y">
                      {encaixeResults.map(p => (
                        <button key={p.id} type="button" onClick={() => handleEncaixeSelectPatient(p)} className="w-full text-left px-4 py-2.5 hover:bg-muted outline-none focus-visible:bg-muted">
                          <p className="font-semibold text-sm text-foreground">{p.full_name || p.paciente}</p>
                          <p className="text-xs text-muted-foreground">CPF: {maskCPF(p.cpf || "")} {p.municipio ? `• ${p.municipio}` : ""}</p>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <div className="grid sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <Label className={ROTULO}>CPF <span className="font-normal text-muted-foreground">(opcional)</span></Label>
                  <Input value={encaixeForm.cpf} onChange={e => setEncaixeForm(p => ({ ...p, cpf: maskCPF(e.target.value) }))} className={cn(CAMPO, "tabular-nums")} placeholder="000.000.000-00" inputMode="numeric" />
                </div>
                <div className="space-y-1.5">
                  <Label className={ROTULO}>CNS / SUS <span className="font-normal text-muted-foreground">(opcional)</span></Label>
                  <Input value={maskCNS(encaixeForm.sus)} inputMode="numeric" onChange={e => setEncaixeForm(p => ({ ...p, sus: soDigitos(e.target.value).slice(0, 15) }))} className={cn(CAMPO, "tabular-nums")} placeholder="000 0000 0000 0000" />
                </div>
              {/* Nascimento */}
              <div className="space-y-1.5">
                <Label className={ROTULO}>Data de nascimento</Label>
                <Input type="date" value={encaixeForm.birth_date} onChange={e => setEncaixeForm(p => ({ ...p, birth_date: e.target.value }))} className={CAMPO} />
              </div>
              </div>
              </section>

              <section className="space-y-2 border-t pt-3">
                <h4 className="text-base font-semibold text-foreground">Procedimentos</h4>
                {encaixeExams.map((exam, idx) => (
                  <div key={exam.id} className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className={cn("text-sm font-semibold text-foreground", encaixeExams.length === 1 && "sr-only")}>Exame {idx + 1}</span>
                      {encaixeExams.length > 1 && (
                        <button type="button" aria-label={`Remover exame ${idx + 1}`} onClick={() => removeEncaixeExam(exam.id)} className={cn("h-8 w-8 flex items-center justify-center rounded-lg text-destructive hover:bg-muted", FOCO)}>
                          <Trash2 aria-hidden className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5 min-w-0">
                        <Label className={ROTULO}>Procedimento</Label>
                        <select
                          value={exam.procedure_name}
                          onChange={e => updateEncaixeExam(exam.id, "procedure_name", e.target.value)}
                          className={SELECT}
                          required
                          aria-invalid={tentouEncaixe && !exam.procedure_name}
                        >
                          <option value="">Selecione...</option>
                          {dynamicProcedures.map(p => <option key={p} value={p}>{p}</option>)}
                        </select>
                        {tentouEncaixe && !exam.procedure_name && <p role="alert" className="text-sm font-medium text-destructive">Selecione o procedimento.</p>}
                      </div>
                      <div className="space-y-1.5 min-w-0">
                        <Label className={ROTULO}>Especificação</Label>
                        <select
                          value={exam.exam_type}
                          onChange={e => updateEncaixeExam(exam.id, "exam_type", e.target.value)}
                          className={SELECT}
                        >
                          <option value="">Nenhuma</option>
                          {(dynamicTypes[exam.procedure_name] || []).map(t => <option key={t} value={t}>{t}</option>)}
                        </select>
                      </div>
                    </div>
                    {slotWarnings[exam.id] && (
                      <div role="alert" className="flex items-center gap-2 p-2 bg-amber-50 border border-amber-200 rounded-lg">
                        <AlertTriangle aria-hidden className="h-4 w-4 text-amber-800 shrink-0" />
                        <p className="text-xs font-semibold text-amber-800">{slotWarnings[exam.id]}</p>
                      </div>
                    )}
                  </div>
                ))}
                <Button type="button" variant="outline" size="sm" onClick={addEncaixeExam} className="gap-1">
                  <Plus className="h-3.5 w-3.5" /> Adicionar exame
                </Button>
              </section>

              <section className="space-y-2 border-t pt-3">
              <h4 className="text-base font-semibold text-foreground">Encaminhamento</h4>
              <div className="grid sm:grid-cols-3 gap-3 items-start">
              {/* Prioridade */}
              <div className="space-y-1.5">
                <Label className={ROTULO}>Prioridade</Label>
                <select value={encaixeForm.priority} onChange={e => setEncaixeForm(p => ({ ...p, priority: e.target.value }))} className={SELECT}>
                  <option value="Sem Prioridade">Normal</option>
                  <option value="Idoso (60+)">Idoso 60+</option>
                  <option value="Gestante">Gestante</option>
                  <option value="Prioritário">Prioritário</option>
                </select>
              </div>
              <div className="space-y-2">
              {/* Unidade de Origem */}
              <div className="space-y-1.5">
                <Label className={ROTULO}>Unidade de origem</Label>
                <select value={encaixeForm.origin_id} onChange={e => setEncaixeForm(p => ({ ...p, origin_id: e.target.value }))} className={SELECT}>
                  <option value="">Selecionar...</option>
                  {origins.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
                  <option value="NOVO">+ Cadastrar nova</option>
                </select>
              </div>
              {encaixeForm.origin_id === "NOVO" && (
                <div className="space-y-1.5">
                  <Label className={ROTULO}>Nome da nova unidade</Label>
                  <Input aria-invalid={tentouEncaixe && !encaixeForm.new_origin_name.trim()} placeholder="Nome da unidade..." value={encaixeForm.new_origin_name} onChange={e => setEncaixeForm(p => ({ ...p, new_origin_name: e.target.value.toUpperCase() }))} className={CAMPO} />
                  {tentouEncaixe && !encaixeForm.new_origin_name.trim() && <p role="alert" className="text-sm font-medium text-destructive">Informe o nome da unidade.</p>}
                </div>
              )}
              </div>
              {/* Chave SISREG — condicional */}
              <div className="space-y-1.5">
                <Label className={ROTULO}>
                  Chave SISREG {isEncaixeSisreg ? <span className="text-destructive">*obrigatória</span> : <span className="font-normal text-muted-foreground">(opcional)</span>}
                </Label>
                <Input
                  value={encaixeForm.chave_sisreg}
                  onChange={e => setEncaixeForm(p => ({ ...p, chave_sisreg: e.target.value }))}
                  required={isEncaixeSisreg}
                  inputMode="numeric"
                  placeholder={isEncaixeSisreg ? "Obrigatório, apenas números" : "Opcional..."}
                  aria-invalid={tentouEncaixe && isEncaixeSisreg && !encaixeForm.chave_sisreg.trim()}
                  className={CAMPO}
                />
                {tentouEncaixe && isEncaixeSisreg && !encaixeForm.chave_sisreg.trim() && <p role="alert" className="text-sm font-medium text-destructive">Chave SISREG é obrigatória quando a unidade de origem é SISREG.</p>}
              </div>
              </div>
              </section>
            </form>
          </div>

          <div className="pb-3 shrink-0 flex flex-wrap justify-end gap-2">
            <SheetClose asChild><Button type="button" variant="outline" className="h-10">Cancelar</Button></SheetClose>
            <BotaoOcupado form="encaixe-form" type="submit" ocupado={isSubmittingEncaixe} textoOcupado="Registrando..." className="h-10 min-w-64">
              {`Confirmar encaixe (${encaixeExams.length} exame${encaixeExams.length > 1 ? 's' : ''})`}
            </BotaoOcupado>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}
