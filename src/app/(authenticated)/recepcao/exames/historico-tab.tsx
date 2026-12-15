"use client"

import { useState, useMemo, useEffect } from "react"
import { createBrowserClient } from "@supabase/ssr"
import { Search, Calendar, User, Activity, FileText, Download, Filter, Loader2, Clock, Trash2, Check, ChevronDown } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { format, parseISO, startOfMonth, endOfMonth, startOfWeek, endOfWeek } from "date-fns"
import { cn } from "@/lib/utils"
import { ptBR } from "date-fns/locale"
import { useAuth } from "@/lib/auth-context"


function MultiSelect({ label, options, selected, onChange, icon: Icon }: any) {
  return (
    <div className="space-y-1.5">
      <Label className="uppercase text-[9px] font-bold tracking-widest text-slate-500 ml-2">{label}</Label>
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline" className="w-full h-12 bg-white border-slate-200 rounded-xl text-[10px] font-bold uppercase tracking-widest justify-between px-4 hover:bg-slate-50 hover:border-teal-300 transition-all shadow-sm text-slate-700">
            <div className="flex items-center gap-3 truncate">
              {Icon && <Icon className="h-4 w-4 text-teal-600" />}
              {selected.length === 0 ? "TODOS" : selected.length === 1 ? selected[0] : `${selected.length} SELECIONADOS`}
            </div>
            <ChevronDown className="h-4 w-4 text-slate-400" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-2 rounded-xl shadow-lg border-slate-100 bg-white z-50">
          <div className="max-h-[300px] overflow-y-auto no-scrollbar space-y-1">
            <button
              onClick={() => onChange([])}
              className="w-full text-left px-4 py-3 rounded-lg text-[10px] font-bold uppercase hover:bg-slate-50 transition-colors flex items-center justify-between group text-slate-600 hover:text-slate-800"
            >
              <span>MOSTRAR TODOS</span>
              {selected.length === 0 && <Check className="h-4 w-4 text-teal-600" />}
            </button>
            <div className="h-px bg-slate-100 my-1" />
            {options.map((opt: string) => {
              const isSelected = selected.includes(opt)
              return (
                <button
                  key={opt}
                  onClick={() => {
                    if (isSelected) onChange(selected.filter((s: string) => s !== opt))
                    else onChange([...selected, opt])
                  }}
                  className={`w-full text-left px-4 py-3 rounded-lg text-[10px] font-bold uppercase transition-all flex items-center justify-between group ${isSelected ? 'bg-teal-50 text-teal-700' : 'hover:bg-slate-50 text-slate-600 hover:text-slate-800'}`}
                >
                  <span className="truncate pr-4">{opt}</span>
                  {isSelected && <Check className="h-4 w-4 text-teal-600" />}
                </button>
              )
            })}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  )
}


export default function HistoricoTab() {
  const { user, logos } = useAuth()
  const [loading, setLoading] = useState(true)
  const [appointments, setAppointments] = useState<any[]>([])
  const [selectedPatient, setSelectedPatient] = useState<any>(null)

  // Filters
  const [searchTerm, setSearchTerm] = useState("")
  const [startDate, setStartDate] = useState(format(startOfMonth(new Date()), "yyyy-MM-dd"))
  const [endDate, setEndDate] = useState(format(endOfMonth(new Date()), "yyyy-MM-dd"))
  const [selectedProcedures, setSelectedProcedures] = useState<string[]>([])
  const [selectedTypes, setSelectedTypes] = useState<string[]>([])
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([])
  const [selectedReceptionist, setSelectedReceptionist] = useState("")

  const supabase = useMemo(() => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!), [])

  const loadAppointments = async () => {
    setLoading(true)
    try {
      let query = supabase
        .from("exam_appointments")
        .select("*")
        .order("exam_date", { ascending: false })
        .order("exam_time", { ascending: false })

      if (startDate) query = query.gte("exam_date", startDate)
      if (endDate) query = query.lte("exam_date", endDate)

      const { data, error } = await query
      if (!error && data) {
        setAppointments(data)
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadAppointments()
  }, [startDate, endDate])

  const normalizeProcedureName = (name: string) => {
    if (!name) return "NÃO INFORMADO"
    const n = name.toUpperCase()
    if (n.includes("TOMOGRAFIA")) {
      // Include Angiotomografia as contrast tomography as requested
      if (n.includes("COM CONTRASTE") || n.includes("ANGIOTOMOGRAFIA") || n.includes("ANGIO")) {
        return "TOMOGRAFIA COM CONTRASTE"
      }
      return "TOMOGRAFIA"
    }
    return n
  }

  const baseAppointments = useMemo(() => {
    return appointments.filter(appt => {
      const searchLower = searchTerm.toLowerCase()
      const matchesSearch = !searchTerm ||
        appt.patient_name.toLowerCase().includes(searchLower) ||
        (appt.cpf && appt.cpf.includes(searchTerm)) ||
        (appt.sus && appt.sus.includes(searchTerm))

      const matchesProcedure = selectedProcedures.length === 0 || selectedProcedures.includes(normalizeProcedureName(appt.procedure_name))
      const matchesType = selectedTypes.length === 0 || selectedTypes.includes(appt.exam_type)
      const matchesReceptionist = !selectedReceptionist || appt.receptionist_name === selectedReceptionist

      return matchesSearch && matchesProcedure && matchesType && matchesReceptionist
    })
  }, [appointments, searchTerm, selectedProcedures, selectedTypes, selectedReceptionist])

  const filteredAppointments = useMemo(
    () => selectedStatuses.length === 0 ? baseAppointments : baseAppointments.filter(a => selectedStatuses.includes(a.status)),
    [baseAppointments, selectedStatuses],
  )
  const contagemStatus = useMemo(() => {
    const c: Record<string, number> = {}
    baseAppointments.forEach(a => { c[a.status] = (c[a.status] || 0) + 1 })
    return c
  }, [baseAppointments])
  const [limite, setLimite] = useState(50)
  useEffect(() => { setLimite(50) }, [searchTerm, selectedProcedures, selectedTypes, selectedStatuses, selectedReceptionist, startDate, endDate])

  const availableProcedures = useMemo(() => {
    const set = new Set<string>()
    appointments.forEach(a => set.add(normalizeProcedureName(a.procedure_name)))
    return Array.from(set).sort()
  }, [appointments])

  const availableTypes = useMemo(() => {
    const filteredByType = selectedProcedures.length === 0
      ? appointments
      : appointments.filter(a => selectedProcedures.includes(normalizeProcedureName(a.procedure_name)))

    return Array.from(new Set(filteredByType.map(a => a.exam_type).filter(Boolean))).sort()
  }, [appointments, selectedProcedures])

  const availableStatuses = useMemo(() => Array.from(new Set(appointments.map(a => a.status).filter(Boolean))), [appointments])
  const receptionists = useMemo(() => Array.from(new Set(appointments.map(a => a.receptionist_name).filter(Boolean))), [appointments])

  const generateRelatorioPDF = () => {
    const printWindow = window.open("", "_blank")
    if (!printWindow) return

    const logoHtml = `
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; border-bottom: 2px solid #000; padding-bottom: 15px;">
        <div style="display: flex; gap: 20px; height: 60px;">
          ${logos?.logo_hto ? `<img src="${logos.logo_hto}" style="height: 100%;"/>` : ""}
          ${logos?.logo_instituto ? `<img src="${logos.logo_instituto}" style="height: 100%;"/>` : ""}
          ${logos?.logo_maranhao ? `<img src="${logos.logo_maranhao}" style="height: 100%;"/>` : ""}
          ${logos?.logo_sus ? `<img src="${logos.logo_sus}" style="height: 100%;"/>` : ""}
        </div>
        <div style="text-align: right; font-size: 8pt; font-weight: bold; opacity: 0.6;">
          EMITIDO EM ${format(new Date(), 'dd/MM/yyyy HH:mm')}
        </div>
      </div>
    `

    const content = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Relatório de Atendimentos - Exames</title>
        <style>
          @page { size: A4 portrait; margin: 10mm; }
          body { font-family: sans-serif; color: #000; line-height: 1.4; margin: 0; padding: 0; }
          h1 { font-size: 14pt; font-weight: 900; text-align: center; text-transform: uppercase; margin-bottom: 5mm; }
          table { width: 100%; border-collapse: collapse; border: 1px solid #000; margin-bottom: 10mm; font-size: 7.5pt; }
          th { background-color: #f0f0f0; border: 1px solid #000; padding: 1.5mm; text-transform: uppercase; font-weight: 800; text-align: left; }
          td { border: 1px solid #000; padding: 1.5mm; text-transform: uppercase; word-break: break-word; }
          .footer { margin-top: 15mm; border-top: 1px solid #000; padding-top: 5mm; text-align: center; font-size: 8pt; font-weight: bold; opacity: 0.5; }
        </style>
      </head>
      <body>
        ${logoHtml}
        <h1>Relatório de Atendimentos - Exames</h1>
        <p style="text-align: center; font-size: 8pt; margin-bottom: 4mm;">PERÍODO: ${format(parseISO(startDate), 'dd/MM/yyyy')} ATÉ ${format(parseISO(endDate), 'dd/MM/yyyy')}</p>
        <p style="text-align: right; font-size: 8pt; margin-bottom: 2mm;"><strong>TOTAL DE REGISTROS: ${filteredAppointments.length}</strong></p>
        <table>
          <thead>
            <tr>
              <th>Paciente</th>
              <th>CPF / SUS</th>
              <th>Chave SISREG</th>
              <th>Procedimento / Exame</th>
              <th>Data / Hora</th>
              <th>Status</th>
              <th>Atendente</th>
            </tr>
          </thead>
          <tbody>
            ${filteredAppointments.map(appt => `
              <tr>
                <td><strong>${appt.patient_name}</strong></td>
                <td>CPF: ${appt.cpf || "---"}<br/>SUS: ${appt.sus || "---"}</td>
                <td>${(appt.chave_sisreg && !appt.chave_sisreg.includes('IMPORT_SISREG')) ? appt.chave_sisreg : "---"}</td>
                <td>${appt.procedure_name}<br/><span style="font-size: 7.5pt; opacity: 0.8;">${appt.exam_type}</span></td>
                <td>${format(parseISO(appt.exam_date), 'dd/MM/yyyy')} ${appt.exam_time}</td>
                <td>${appt.status}</td>
                <td>${appt.receptionist_name || "SISTEMA"}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
        <div class="footer">DESENVOLVIDO POR GUILHERME SANTOS - AVERO AGENCY</div>
        <script>
          window.onload = function() {
            setTimeout(function() { window.print(); }, 500);
          };
        </script>
      </body>
      </html>
    `
    printWindow.document.write(content)
    printWindow.document.close()
  }

  const ROTULO: Record<string, string> = { agendado: "Agendado", presente: "Aguardando", realizando: "Realizando", finalizado: "Finalizado", falta: "Falta" }
  const COR: Record<string, { pill: string; ponto: string }> = {
    agendado: { pill: "bg-sky-50 text-sky-700 border-sky-200", ponto: "bg-sky-500" },
    presente: { pill: "bg-orange-50 text-orange-700 border-orange-200", ponto: "bg-orange-500" },
    realizando: { pill: "bg-blue-50 text-blue-700 border-blue-200", ponto: "bg-blue-500" },
    finalizado: { pill: "bg-emerald-50 text-emerald-700 border-emerald-200", ponto: "bg-emerald-500" },
    falta: { pill: "bg-rose-50 text-rose-700 border-rose-200", ponto: "bg-rose-500" },
  }
  const corDe = (st: string) => COR[st] || { pill: "bg-slate-50 text-slate-600 border-slate-200", ponto: "bg-slate-400" }
  // Agendamentos antigos gravaram o texto "LOGADO" em vez do nome de quem agendou
  const atendente = (n?: string | null) => (!n ? "Sistema" : n.trim().toUpperCase() === "LOGADO" ? <span className="text-slate-300 normal-case font-medium">Não registrado</span> : n)
  const hojeIso = format(new Date(), "yyyy-MM-dd")
  const atalhos = [
    { r: "Hoje", i: hojeIso, f: hojeIso },
    { r: "Esta semana", i: format(startOfWeek(new Date(), { weekStartsOn: 1 }), "yyyy-MM-dd"), f: format(endOfWeek(new Date(), { weekStartsOn: 1 }), "yyyy-MM-dd") },
    { r: "Este mês", i: format(startOfMonth(new Date()), "yyyy-MM-dd"), f: format(endOfMonth(new Date()), "yyyy-MM-dd") },
  ]
  const filtrosAtivos = selectedProcedures.length > 0 || selectedTypes.length > 0 || selectedStatuses.length > 0 || !!searchTerm || !!selectedReceptionist
  const visiveis = filteredAppointments.slice(0, limite)

  return (
    <div className="space-y-5 animate-in fade-in duration-500 pb-24">
      {/* FILTROS */}
      <div className="bg-white rounded-2xl p-4 md:p-5 shadow-sm border border-slate-100 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-xl bg-teal-50 text-teal-600 border border-teal-100 grid place-items-center"><Clock className="h-5 w-5" /></div>
            <div>
              <h2 className="text-base font-bold text-slate-800 leading-tight">Histórico de exames</h2>
              <p className="text-[11px] text-slate-400 font-medium">
                <b className="text-slate-600 tabular-nums">{filteredAppointments.length.toLocaleString("pt-BR")}</b> {filteredAppointments.length === 1 ? "registro" : "registros"} no período
              </p>
            </div>
          </div>
          <Button onClick={generateRelatorioPDF} className="h-11 px-5 rounded-xl bg-teal-500 text-white font-bold text-xs hover:bg-teal-600 shadow-sm gap-2">
            <Download className="h-4 w-4" /> Exportar relatório
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-4 space-y-1.5">
            <Label className="text-[11px] font-semibold text-slate-600 ml-1">Busca</Label>
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input placeholder="Nome, CPF ou cartão SUS" value={searchTerm} onChange={e => setSearchTerm(e.target.value)}
                className="pl-10 h-12 bg-white border-slate-200 rounded-xl text-xs font-semibold text-slate-700 shadow-sm focus:border-teal-400" />
            </div>
          </div>
          <div className="lg:col-span-2 space-y-1.5">
            <Label className="text-[11px] font-semibold text-slate-600 ml-1">De</Label>
            <Input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="h-12 px-4 bg-white border-slate-200 rounded-xl text-xs font-semibold text-slate-700 shadow-sm focus:border-teal-400" />
          </div>
          <div className="lg:col-span-2 space-y-1.5">
            <Label className="text-[11px] font-semibold text-slate-600 ml-1">Até</Label>
            <Input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className="h-12 px-4 bg-white border-slate-200 rounded-xl text-xs font-semibold text-slate-700 shadow-sm focus:border-teal-400" />
          </div>
          <div className="lg:col-span-2"><MultiSelect label="Procedimento" options={availableProcedures} selected={selectedProcedures} onChange={setSelectedProcedures} icon={Activity} /></div>
          <div className="lg:col-span-2"><MultiSelect label="Exame / tipo" options={availableTypes} selected={selectedTypes} onChange={setSelectedTypes} icon={Search} /></div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {atalhos.map(a => {
            const ativo = startDate === a.i && endDate === a.f
            return (
              <button key={a.r} onClick={() => { setStartDate(a.i); setEndDate(a.f) }}
                className={cn("h-9 px-3.5 rounded-xl text-xs font-bold border transition-all", ativo ? "bg-teal-600 border-teal-600 text-white" : "bg-white border-slate-200 text-slate-600 hover:border-teal-400 hover:text-teal-700")}>
                {a.r}
              </button>
            )
          })}
          <span className="h-5 w-px bg-slate-200 mx-1" />
          {Object.keys(ROTULO).filter(st => contagemStatus[st] || selectedStatuses.includes(st)).map(st => {
            const ativo = selectedStatuses.includes(st)
            return (
              <button key={st} aria-pressed={ativo}
                onClick={() => setSelectedStatuses(l => l.includes(st) ? l.filter(x => x !== st) : [...l, st])}
                className={cn("h-9 pl-3 pr-2 rounded-xl text-xs font-bold border inline-flex items-center gap-2 transition-all", ativo ? "bg-slate-800 border-slate-800 text-white" : "bg-white border-slate-200 text-slate-600 hover:border-slate-300")}>
                <span className={cn("h-2 w-2 rounded-full", corDe(st).ponto)} />{ROTULO[st]}
                <span className={cn("min-w-5 h-5 px-1.5 rounded-lg grid place-items-center text-[10px] tabular-nums", ativo ? "bg-white/20" : "bg-slate-100 text-slate-600")}>{contagemStatus[st] || 0}</span>
              </button>
            )
          })}
          {receptionists.length > 0 && (
            <select value={selectedReceptionist} onChange={e => setSelectedReceptionist(e.target.value)}
              className="h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-600 outline-none focus:border-teal-400 cursor-pointer">
              <option value="">Todos os atendentes</option>
              {receptionists.map(r => <option key={r} value={r}>{r}</option>)}
            </select>
          )}
          {filtrosAtivos && (
            <button onClick={() => { setSelectedProcedures([]); setSelectedTypes([]); setSelectedStatuses([]); setSearchTerm(""); setSelectedReceptionist("") }}
              className="h-9 px-3 rounded-xl text-xs font-bold text-rose-600 bg-rose-50 border border-rose-100 hover:bg-rose-100 ml-auto inline-flex items-center gap-1.5">
              <Trash2 className="h-3.5 w-3.5" /> Limpar filtros
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="h-64 flex flex-col items-center justify-center gap-3">
          <Loader2 className="h-9 w-9 animate-spin text-teal-500" />
          <p className="text-xs font-semibold text-slate-400">Carregando histórico...</p>
        </div>
      ) : (
        <div className="bg-white rounded-3xl overflow-hidden shadow-sm border border-slate-200/70">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm min-w-[960px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold uppercase tracking-widest text-slate-500">
                  <th className="py-3.5 pl-6 pr-4">Paciente</th>
                  <th className="py-3.5 px-4">Documentos</th>
                  <th className="py-3.5 px-4">Exame</th>
                  <th className="py-3.5 px-4">Data e hora</th>
                  <th className="py-3.5 px-4">Chave SISREG</th>
                  <th className="py-3.5 px-4">Atendente</th>
                  <th className="py-3.5 pl-4 pr-6">Situação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visiveis.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-8 py-20 text-center">
                      <div className="mx-auto h-14 w-14 rounded-2xl bg-slate-50 border border-slate-200 grid place-items-center mb-3"><Search className="h-6 w-6 text-slate-300" /></div>
                      <p className="text-sm font-bold text-slate-600">Nenhum registro encontrado</p>
                      <p className="text-xs text-slate-400 mt-1">Mude o período ou limpe os filtros.</p>
                    </td>
                  </tr>
                ) : visiveis.map(appt => {
                  const chave = (appt.chave_sisreg && !appt.chave_sisreg.includes('IMPORT_SISREG')) ? appt.chave_sisreg : null
                  const cor = corDe(appt.status)
                  return (
                    <tr key={appt.id} onClick={() => setSelectedPatient(appt)} className="group cursor-pointer hover:bg-teal-50/40 transition-colors">
                      <td className="py-3.5 pl-6 pr-4">
                        <div className="flex items-center gap-3">
                          <span className="font-bold text-slate-800 uppercase text-[13px] leading-tight">{appt.patient_name}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-[11px] leading-5 whitespace-nowrap">
                        <p className="text-slate-400 font-semibold">CPF <span className="font-mono text-slate-700">{appt.cpf || "—"}</span></p>
                        <p className="text-slate-400 font-semibold">SUS <span className="font-mono text-slate-700">{appt.sus || "—"}</span></p>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-bold text-slate-800 text-xs uppercase leading-tight">{appt.procedure_name}</p>
                        {appt.exam_type && <span className="mt-1 inline-block px-2 py-0.5 rounded-md bg-slate-100 text-[10px] font-bold text-slate-500 uppercase">{appt.exam_type}</span>}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <p className="text-xs font-bold text-slate-700 tabular-nums">{format(parseISO(appt.exam_date), 'dd/MM/yyyy')}</p>
                        <p className="text-[11px] font-semibold text-slate-400 tabular-nums">{String(appt.exam_time || "").slice(0, 5)}</p>
                      </td>
                      <td className="py-3.5 px-4">
                        {chave ? <span className="text-[10px] font-bold uppercase tracking-wide text-purple-700 bg-purple-50 px-2.5 py-1 rounded-lg border border-purple-100">{chave}</span> : <span className="text-slate-300">—</span>}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-semibold text-slate-600 uppercase">{atendente(appt.receptionist_name)}</td>
                      <td className="py-3.5 pl-4 pr-6">
                        <span className={cn("inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-[11px] font-bold whitespace-nowrap", cor.pill)}>
                          <span className={cn("h-2 w-2 rounded-full", cor.ponto)} />{ROTULO[appt.status] || appt.status}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {filteredAppointments.length > 0 && (
            <div className="bg-slate-50 px-6 py-3.5 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
              <span className="text-xs text-slate-500 tabular-nums">Mostrando <b className="text-slate-800">{visiveis.length.toLocaleString("pt-BR")}</b> de <b className="text-slate-800">{filteredAppointments.length.toLocaleString("pt-BR")}</b></span>
              {filteredAppointments.length > limite && (
                <button onClick={() => setLimite(l => l + 50)} className="h-9 px-4 rounded-xl text-xs font-bold text-teal-700 bg-white border border-teal-200 hover:bg-teal-50">
                  Mostrar mais {Math.min(50, filteredAppointments.length - limite)}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* PAINEL LATERAL COM DETALHES DO PACIENTE E HISTÓRICO COMPLETO */}
      <Sheet open={!!selectedPatient} onOpenChange={(open) => !open && setSelectedPatient(null)}>
        <SheetContent side="right" className="min-w-[400px] w-[500px] sm:max-w-[600px] sm:w-[90vw] p-0 border-l border-slate-200 bg-slate-50 overflow-hidden flex flex-col shadow-2xl">
          <SheetHeader className="p-8 bg-white border-b border-slate-100 shrink-0 relative z-10">
            <div className="flex items-center gap-5">
              <div className="h-14 w-14 rounded-2xl bg-teal-50 border border-teal-100 text-teal-600 flex items-center justify-center font-bold text-xl uppercase shadow-sm">
                {selectedPatient?.patient_name.charAt(0)}
              </div>
              <div>
                <SheetTitle className="text-xl font-bold font-space uppercase tracking-tight text-slate-800">
                  {selectedPatient?.patient_name}
                </SheetTitle>
                <div className="flex items-center gap-3 mt-1">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5"><Calendar className="h-3.5 w-3.5 text-teal-400" /> Histórico de Exames</span>
                </div>
              </div>
            </div>
          </SheetHeader>

          <div className="flex-1 overflow-y-auto p-8 space-y-8">
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 space-y-4">
              <h3 className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-2 border-b border-slate-50 pb-2">Dados do Paciente</h3>
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                  <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-1">CPF</p>
                  <p className="font-bold text-slate-700 text-xs whitespace-nowrap">{selectedPatient?.cpf || "Não Informado"}</p>
                </div>
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                  <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-1">Cartão SUS</p>
                  <p className="font-bold text-slate-700 text-xs whitespace-nowrap">{selectedPatient?.sus || "Não Informado"}</p>
                </div>
                <div className="bg-purple-50 p-3 rounded-xl border border-purple-100 col-span-2">
                  <p className="text-[9px] font-bold text-purple-400 uppercase tracking-wider mb-1">Chave SISREG</p>
                  <p className="font-bold text-purple-700 uppercase text-xs">{(selectedPatient?.chave_sisreg && !selectedPatient.chave_sisreg.includes('IMPORT_SISREG')) ? selectedPatient.chave_sisreg : "Não Informado"}</p>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <h3 className="text-[10px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 pb-2">Todos os Agendamentos Cadastrados</h3>
              <div className="space-y-3 relative pl-4 border-l-2 border-teal-100">
                {appointments.filter(a => (a.cpf === selectedPatient?.cpf && a.cpf) || (a.sus === selectedPatient?.sus && a.sus)).length > 0
                  ? appointments.filter(a => (a.cpf === selectedPatient?.cpf && a.cpf) || (a.sus === selectedPatient?.sus && a.sus)).map((historyItem, idx) => (
                    <div key={idx} className="relative bg-white p-5 rounded-2xl shadow-sm border border-slate-100 ml-2 hover:border-teal-200 transition-colors">
                      <div className="absolute top-6 -left-[23px] w-3 h-3 rounded-full bg-teal-400 border-[3px] border-slate-50 shadow-sm" />
                      <div className="flex justify-between items-start mb-2">
                        <div>
                          <p className="text-xs font-bold text-slate-800 uppercase">{historyItem.procedure_name}</p>
                          <p className="text-[9px] font-bold text-slate-400 uppercase">{historyItem.exam_type}</p>
                        </div>
                        <span className={`px-2 py-1 text-[8px] rounded-md uppercase font-bold tracking-wider border ${historyItem.status === 'presente' ? 'bg-emerald-50 text-emerald-600 border-emerald-100' :
                            historyItem.status === 'falta' ? 'bg-rose-50 text-rose-600 border-rose-100' :
                              'bg-cyan-50 text-cyan-600 border-cyan-100'
                          }`}>
                          {historyItem.status}
                        </span>
                      </div>
                      <div className="mt-3 pt-3 border-t border-slate-50 flex items-center justify-between text-[9px] font-bold text-slate-500">
                        <span className="flex items-center gap-1.5"><Calendar className="h-3 w-3 text-emerald-500" /> {format(parseISO(historyItem.exam_date), 'dd/MM/yyyy')}</span>
                        <span className="flex items-center gap-1.5"><Clock className="h-3 w-3 text-orange-400" /> {historyItem.exam_time}</span>
                        <span className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 px-2.5 py-1 rounded-md">{historyItem.receptionist_name || "SISTEMA"}</span>
                       </div>
                    </div>
                  ))
                  : (
                    <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-100 ml-2">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider text-center">Nenhum histórico passado encontrado.</p>
                    </div>
                  )
                }
              </div>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}
