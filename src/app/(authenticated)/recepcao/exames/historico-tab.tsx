"use client"

import { useState, useMemo, useEffect } from "react"
import { createBrowserClient } from "@supabase/ssr"
import { Search, Calendar, Activity, Download, Loader2, Clock, Trash2, Check, ChevronDown, ClipboardList, Users, CheckCircle2, UserX } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { format, parseISO, startOfMonth, endOfMonth, startOfWeek, endOfWeek } from "date-fns"
import { cn } from "@/lib/utils"
import { ptBR } from "date-fns/locale"
import { useAuth } from "@/lib/auth-context"
import { maskCPF, maskCNS } from "@/lib/mascaras"
import { ehPacienteTeste } from "@/lib/paciente-teste"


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
  // Cartões de resumo (o paciente de teste nunca conta como produção)
  const resumo = useMemo(() => {
    const reais = filteredAppointments.filter(a => !ehPacienteTeste(a.patient_name, a.cpf))
    const validos = reais.filter(a => a.status !== "cancelado")
    const finalizados = validos.filter(a => a.status === "finalizado").length
    const faltas = validos.filter(a => a.status === "falta").length
    const decididos = finalizados + faltas
    return {
      exames: validos.length,
      pacientes: new Set(validos.map(a => a.cpf || a.sus || a.patient_name)).size,
      finalizados,
      faltas,
      abs: decididos > 0 ? Math.round((faltas / decididos) * 100) : 0,
    }
  }, [filteredAppointments])

  // Histórico completo do paciente aberto (não só o período filtrado)
  const [historicoPaciente, setHistoricoPaciente] = useState<any[]>([])
  const [carregandoHist, setCarregandoHist] = useState(false)
  useEffect(() => {
    if (!selectedPatient) { setHistoricoPaciente([]); return }
    let vivo = true
    ;(async () => {
      setCarregandoHist(true)
      const chaves = [selectedPatient.cpf && `cpf.eq.${selectedPatient.cpf}`, selectedPatient.sus && `sus.eq.${selectedPatient.sus}`].filter(Boolean) as string[]
      let q = supabase.from("exam_appointments").select("*").order("exam_date", { ascending: false }).order("exam_time", { ascending: false })
      q = chaves.length ? q.or(chaves.join(",")) : q.eq("patient_name", selectedPatient.patient_name)
      const { data } = await q
      if (vivo) { setHistoricoPaciente(data || []); setCarregandoHist(false) }
    })()
    return () => { vivo = false }
  }, [selectedPatient, supabase])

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

    const esc = (v: any) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    // Relatório é produção: o paciente de teste não entra
    const linhas = filteredAppointments.filter(a => !ehPacienteTeste(a.patient_name, a.cpf))
    const validos = linhas.filter(a => a.status !== "cancelado")
    const fin = validos.filter(a => a.status === "finalizado").length
    const fal = validos.filter(a => a.status === "falta").length
    const abs = fin + fal > 0 ? Math.round((fal / (fin + fal)) * 100) : 0
    const pacs = new Set(validos.map(a => a.cpf || a.sus || a.patient_name)).size
    const filtros = [
      selectedProcedures.length ? `Procedimento: ${selectedProcedures.join(", ")}` : "",
      selectedTypes.length ? `Exame: ${selectedTypes.join(", ")}` : "",
      selectedStatuses.length ? `Situação: ${selectedStatuses.map(x => ROTULO[x] || x).join(", ")}` : "",
      selectedReceptionist ? `Atendente: ${selectedReceptionist}` : "",
      searchTerm ? `Busca: ${searchTerm}` : "",
    ].filter(Boolean).join("  •  ")
    const corSt: Record<string, string> = { agendado: "#0369a1;background:#e0f2fe", presente: "#c2410c;background:#ffedd5", realizando: "#1d4ed8;background:#dbeafe", finalizado: "#047857;background:#d1fae5", falta: "#be123c;background:#ffe4e6", cancelado: "#475569;background:#f1f5f9" }

    const logoHtml = `
      <div class="topo">
        <div class="logos">
          ${logos?.logo_hto ? `<img src="${logos.logo_hto}"/>` : ""}
          ${logos?.logo_instituto ? `<img src="${logos.logo_instituto}"/>` : ""}
          ${logos?.logo_maranhao ? `<img src="${logos.logo_maranhao}"/>` : ""}
          ${logos?.logo_sus ? `<img src="${logos.logo_sus}"/>` : ""}
        </div>
        <div class="emissao">Emitido em ${format(new Date(), "dd/MM/yyyy 'às' HH:mm")}${user?.name ? `<br/>por ${esc(user.name)}` : ""}</div>
      </div>
    `

    const content = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8" />
        <title>Relatório de Atendimentos - Exames</title>
        <style>
          @page { size: A4 portrait; margin: 10mm 8mm 12mm; }
          * { box-sizing: border-box; }
          body { font-family: "Segoe UI", Arial, sans-serif; color: #0f172a; margin: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          .topo { display: flex; justify-content: space-between; align-items: center; padding-bottom: 4mm; border-bottom: 2px solid #0f766e; }
          .logos { display: flex; gap: 5mm; height: 12mm; align-items: center; }
          .logos img { height: 100%; }
          .emissao { text-align: right; font-size: 8pt; color: #64748b; line-height: 1.4; }
          h1 { font-size: 15pt; margin: 5mm 0 1mm; color: #0f172a; letter-spacing: -0.3px; }
          .sub { font-size: 9pt; color: #475569; margin: 0 0 1mm; }
          .filtros { font-size: 8pt; color: #64748b; margin: 0 0 4mm; }
          .resumo { display: flex; gap: 3mm; margin: 4mm 0 5mm; }
          .resumo div { flex: 1; border: 1px solid #cbd5e1; border-left: 3px solid #0f766e; border-radius: 2mm; padding: 2.5mm 3.5mm; }
          .resumo b { display: block; font-size: 15pt; line-height: 1.1; }
          .resumo span { font-size: 7.5pt; color: #64748b; text-transform: uppercase; letter-spacing: .5px; font-weight: 700; }
          table { width: 100%; border-collapse: collapse; font-size: 7.5pt; table-layout: fixed; }
          thead { display: table-header-group; }
          th { background: #0f766e; color: #fff; padding: 1.8mm 1.6mm; text-align: left; font-size: 7.5pt; text-transform: uppercase; letter-spacing: .6px; }
          td { padding: 1.6mm; border-bottom: 1px solid #e2e8f0; vertical-align: top; word-break: break-word; }
          tr { page-break-inside: avoid; }
          tbody tr:nth-child(even) td { background: #f8fafc; }
          .nome { font-weight: 700; text-transform: uppercase; }
          .doc { font-family: Consolas, monospace; font-size: 7pt; line-height: 1.5; color: #334155; }
          .doc i { font-style: normal; color: #94a3b8; font-family: "Segoe UI", Arial, sans-serif; }
          .exame { font-weight: 700; text-transform: uppercase; }
          .tipo { color: #64748b; font-size: 7.5pt; text-transform: uppercase; }
          .quando { white-space: nowrap; font-weight: 700; }
          .quando small { display: block; color: #64748b; font-weight: 600; }
          .pill { display: inline-block; padding: .5mm 2mm; border-radius: 10mm; font-size: 7pt; font-weight: 700; white-space: nowrap; }
          .vazio { color: #cbd5e1; }
          .rodape { margin-top: 6mm; padding-top: 3mm; border-top: 1px solid #cbd5e1; text-align: center; font-size: 7.5pt; color: #94a3b8; font-weight: 600; }
        </style>
      </head>
      <body>
        ${logoHtml}
        <h1>Relatório de atendimentos — Exames</h1>
        <p class="sub">Período: <b>${format(parseISO(startDate), "dd/MM/yyyy")}</b> a <b>${format(parseISO(endDate), "dd/MM/yyyy")}</b></p>
        ${filtros ? `<p class="filtros">Filtros: ${esc(filtros)}</p>` : `<p class="filtros">Sem filtros adicionais</p>`}
        <div class="resumo">
          <div><b>${validos.length}</b><span>Exames</span></div>
          <div><b>${pacs}</b><span>Pacientes</span></div>
          <div><b>${fin}</b><span>Finalizados</span></div>
          <div><b>${fal}</b><span>Faltas (${abs}%)</span></div>
        </div>
        <table>
          <thead>
            <tr>
              <th style="width:21%">Paciente</th>
              <th style="width:17%">Documentos</th>
              <th style="width:19%">Exame</th>
              <th style="width:10%">Data e hora</th>
              <th style="width:10%">Chave SISREG</th>
              <th style="width:9%">Atendente</th>
              <th style="width:14%">Situação</th>
            </tr>
          </thead>
          <tbody>
            ${linhas.map(appt => {
              const chave = (appt.chave_sisreg && !String(appt.chave_sisreg).includes("IMPORT_SISREG")) ? appt.chave_sisreg : ""
              const atend = !appt.receptionist_name ? "Sistema" : String(appt.receptionist_name).trim().toUpperCase() === "LOGADO" ? "" : appt.receptionist_name
              return `
              <tr>
                <td class="nome">${esc(appt.patient_name)}</td>
                <td class="doc">${appt.cpf ? `<i>CPF</i> ${esc(maskCPF(appt.cpf))}` : ""}${appt.cpf && appt.sus ? "<br/>" : ""}${appt.sus ? `<i>SUS</i> ${esc(maskCNS(appt.sus))}` : ""}${!appt.cpf && !appt.sus ? '<span class="vazio">—</span>' : ""}</td>
                <td><span class="exame">${esc(appt.procedure_name)}</span>${appt.exam_type ? `<br/><span class="tipo">${esc(appt.exam_type)}</span>` : ""}</td>
                <td class="quando">${format(parseISO(appt.exam_date), "dd/MM/yyyy")}<small>${esc(String(appt.exam_time || "").slice(0, 5))}</small></td>
                <td class="doc">${chave ? esc(chave) : '<span class="vazio">—</span>'}</td>
                <td>${atend ? esc(atend) : '<span class="vazio">—</span>'}</td>
                <td><span class="pill" style="color:${corSt[appt.status] || "#475569;background:#f1f5f9"}">${esc(ROTULO[appt.status] || appt.status)}</span></td>
              </tr>`
            }).join("")}
          </tbody>
        </table>
        <div class="rodape">Ambulatório Digital · HTO Caxias — ${linhas.length} ${linhas.length === 1 ? "registro" : "registros"} listados</div>
        <script>
          window.onload = function() { setTimeout(function() { window.print(); }, 500); };
        </script>
      </body>
      </html>
    `
    printWindow.document.write(content)
    printWindow.document.close()
  }

  const ROTULO: Record<string, string> = { agendado: "Agendado", presente: "Aguardando", realizando: "Realizando", finalizado: "Finalizado", falta: "Falta", cancelado: "Cancelado" }
  const COR: Record<string, { pill: string; ponto: string }> = {
    agendado: { pill: "bg-sky-50 text-sky-700 border-sky-200", ponto: "bg-sky-500" },
    presente: { pill: "bg-orange-50 text-orange-700 border-orange-200", ponto: "bg-orange-500" },
    realizando: { pill: "bg-blue-50 text-blue-700 border-blue-200", ponto: "bg-blue-500" },
    finalizado: { pill: "bg-emerald-50 text-emerald-700 border-emerald-200", ponto: "bg-emerald-500" },
    falta: { pill: "bg-rose-50 text-rose-700 border-rose-200", ponto: "bg-rose-500" },
    cancelado: { pill: "bg-slate-100 text-slate-500 border-slate-200", ponto: "bg-slate-400" },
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

      {/* RESUMO DO PERÍODO */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          { r: "Exames", n: resumo.exames, d: "no período e filtros", icon: ClipboardList, cor: "bg-teal-50 text-teal-600 border-teal-100" },
          { r: "Pacientes", n: resumo.pacientes, d: "atendidos ou agendados", icon: Users, cor: "bg-blue-50 text-blue-600 border-blue-100" },
          { r: "Finalizados", n: resumo.finalizados, d: "exames realizados", icon: CheckCircle2, cor: "bg-emerald-50 text-emerald-600 border-emerald-100" },
          { r: "Faltas", n: resumo.faltas, d: `${resumo.abs}% de absenteísmo`, icon: UserX, cor: "bg-rose-50 text-rose-600 border-rose-100" },
        ].map(c => (
          <div key={c.r} className="bg-white rounded-3xl p-5 border border-slate-200/70 shadow-sm flex items-center gap-4">
            <span className={cn("h-12 w-12 rounded-2xl border grid place-items-center shrink-0", c.cor)}><c.icon className="h-6 w-6" /></span>
            <div>
              <p className="text-3xl font-bold text-slate-800 tabular-nums leading-none">{c.n.toLocaleString("pt-BR")}</p>
              <p className="text-sm font-semibold text-slate-600 mt-1">{c.r}</p>
              <p className="text-xs text-slate-400">{c.d}</p>
            </div>
          </div>
        ))}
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
                        <p className="text-slate-400 font-semibold">CPF <span className="font-mono text-slate-700">{appt.cpf ? maskCPF(appt.cpf) : "—"}</span></p>
                        <p className="text-slate-400 font-semibold">SUS <span className="font-mono text-slate-700">{appt.sus ? maskCNS(appt.sus) : "—"}</span></p>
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
        <SheetContent side="right" className="min-w-[400px] w-[520px] sm:max-w-[620px] sm:w-[90vw] p-0 border-l border-slate-200 bg-slate-50 overflow-hidden flex flex-col shadow-2xl">
          <SheetHeader className="px-7 py-6 bg-white border-b border-slate-100 shrink-0 space-y-1">
            <SheetTitle className="text-xl font-bold uppercase text-slate-800 leading-tight">{selectedPatient?.patient_name}</SheetTitle>
            <SheetDescription className="text-xs font-medium text-slate-400">
              {carregandoHist ? "Carregando histórico..." : `${historicoPaciente.length} ${historicoPaciente.length === 1 ? "exame" : "exames"} no histórico completo`}
            </SheetDescription>
          </SheetHeader>

          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200/70 grid grid-cols-2 gap-4">
              <div>
                <p className="text-[11px] font-semibold text-slate-400">CPF</p>
                <p className="font-bold text-slate-800 text-sm mt-0.5">{selectedPatient?.cpf ? maskCPF(selectedPatient.cpf) : "Não informado"}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold text-slate-400">Cartão SUS</p>
                <p className="font-bold text-slate-800 text-sm mt-0.5">{selectedPatient?.sus ? maskCNS(selectedPatient.sus) : "Não informado"}</p>
              </div>
              <div className="col-span-2">
                <p className="text-[11px] font-semibold text-slate-400">Município</p>
                <p className="font-bold text-slate-800 text-sm mt-0.5 uppercase">{[selectedPatient?.municipio, selectedPatient?.estado].filter(Boolean).join(" / ") || "Não informado"}</p>
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="text-sm font-bold text-slate-700">Todos os exames deste paciente</h3>
              {carregandoHist ? (
                <div className="py-12 flex justify-center"><Loader2 className="h-7 w-7 animate-spin text-teal-500" /></div>
              ) : historicoPaciente.length === 0 ? (
                <div className="bg-white p-6 rounded-2xl border border-slate-200/70 text-center text-sm font-semibold text-slate-400">Nenhum exame encontrado.</div>
              ) : (
                <ol className="relative border-l-2 border-teal-100 ml-2 space-y-3">
                  {historicoPaciente.map(h => {
                    const cor = corDe(h.status)
                    const chaveH = (h.chave_sisreg && !h.chave_sisreg.includes("IMPORT_SISREG")) ? h.chave_sisreg : null
                    return (
                      <li key={h.id} className="relative pl-5">
                        <span className={cn("absolute -left-[7px] top-5 h-3 w-3 rounded-full ring-4 ring-slate-50", cor.ponto)} />
                        <div className="bg-white p-4 rounded-2xl border border-slate-200/70 shadow-sm">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="text-[13px] font-bold text-slate-800 uppercase leading-snug">{h.procedure_name}</p>
                              {h.exam_type && <p className="text-xs font-semibold text-slate-400 uppercase mt-0.5">{h.exam_type}</p>}
                            </div>
                            <span className={cn("shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-bold", cor.pill)}>
                              <span className={cn("h-1.5 w-1.5 rounded-full", cor.ponto)} />{ROTULO[h.status] || h.status}
                            </span>
                          </div>
                          <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-slate-500">
                            <span className="inline-flex items-center gap-1.5 tabular-nums"><Calendar className="h-3.5 w-3.5 text-teal-500" />{format(parseISO(h.exam_date), "dd/MM/yyyy")}</span>
                            <span className="inline-flex items-center gap-1.5 tabular-nums"><Clock className="h-3.5 w-3.5 text-orange-400" />{String(h.exam_time || "").slice(0, 5)}</span>
                            <span className="uppercase">{atendente(h.receptionist_name)}</span>
                            {chaveH && <span className="text-purple-700">SISREG {chaveH}</span>}
                            {h.result_delivered && <span className="text-emerald-600">Resultado entregue</span>}
                          </div>
                        </div>
                      </li>
                    )
                  })}
                </ol>
              )}
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}
