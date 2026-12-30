"use client"

import { FaixaStatus, Cartao, Pilula, BuscaPilula, LISTA_NO_CARTAO } from "./blocos"
import { useState, useMemo, useEffect } from "react"
import { createBrowserClient } from "@supabase/ssr"
import { Search, Calendar, Activity, Download, Clock, Trash2, Check, ChevronDown, ClipboardList, Users, CheckCircle2, UserX, Ban } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { format, parseISO, startOfMonth, endOfMonth } from "date-fns"
import { cn } from "@/lib/utils"
import { Kpi, FOCO, campoSelect } from "@/components/central-dashboards/ui"
import { Listagem } from "@/components/listagem"
import { avisar } from "@/lib/feedback"
import { CabecalhoPagina, Bloco, BarraFerramentas, ICONES, POPUP } from "@/components/pagina"
import { ptBR } from "date-fns/locale"
import { useAuth } from "@/lib/auth-context"
import { maskCPF, maskCNS } from "@/lib/mascaras"
import { ehPacienteTeste } from "@/lib/paciente-teste"


function MultiSelect({ label, options, selected, onChange, icon: Icon }: any) {
  return (
    <div className="space-y-1.5 min-w-0">
      <Label className="text-sm font-medium text-secondary-foreground">{label}</Label>
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline" aria-label={`Filtrar por ${label}`} className="w-full h-10 bg-card border-input rounded-full text-sm font-normal justify-between px-3">
            <span className="flex items-center gap-2 min-w-0">
              {Icon && <Icon aria-hidden className="h-4 w-4 text-muted-foreground" />}
              <span className="truncate">{selected.length === 0 ? "Todos" : selected.length === 1 ? selected[0] : `${selected.length} selecionados`}</span>
            </span>
            <ChevronDown aria-hidden className="h-4 w-4 text-muted-foreground" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-56 p-1 rounded-lg z-50">
          <div className="max-h-[300px] overflow-y-auto space-y-0.5">
            <button
              type="button"
              onClick={() => onChange([])}
              aria-pressed={selected.length === 0}
              className={cn("w-full text-left px-3 py-2 rounded-md text-sm hover:bg-muted flex items-center justify-between gap-2", FOCO)}
            >
              <span>Mostrar todos</span>
              {selected.length === 0 && <Check aria-hidden className="h-4 w-4 text-primary" />}
            </button>
            <div className="h-px bg-border my-1" />
            {options.map((opt: string) => {
              const isSelected = selected.includes(opt)
              return (
                <button
                  key={opt}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => {
                    if (isSelected) onChange(selected.filter((s: string) => s !== opt))
                    else onChange([...selected, opt])
                  }}
                  className={cn("w-full text-left px-3 py-2 rounded-md text-sm flex items-center justify-between gap-2", FOCO, isSelected ? "bg-brand-soft text-brand-strong font-medium" : "hover:bg-muted")}
                >
                  <span className="truncate">{opt}</span>
                  {isSelected && <Check aria-hidden className="h-4 w-4 shrink-0" />}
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
  const [erroCarga, setErroCarga] = useState(false)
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
    setErroCarga(false)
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
      if (error) { setAppointments([]); setErroCarga(true) }
    } catch (e) {
      console.error(e)
      setErroCarga(true)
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
  const [erroHist, setErroHist] = useState(false)
  const [recargaHist, setRecargaHist] = useState(0)
  useEffect(() => {
    if (!selectedPatient) { setHistoricoPaciente([]); return }
    let vivo = true
    ;(async () => {
      setCarregandoHist(true)
      setErroHist(false)
      setHistoricoPaciente([])
      const chaves = [selectedPatient.cpf && `cpf.eq.${selectedPatient.cpf}`, selectedPatient.sus && `sus.eq.${selectedPatient.sus}`].filter(Boolean) as string[]
      let q = supabase.from("exam_appointments").select("*").order("exam_date", { ascending: false }).order("exam_time", { ascending: false })
      q = chaves.length ? q.or(chaves.join(",")) : q.eq("patient_name", selectedPatient.patient_name)
      const { data, error } = await q
      if (vivo) { setHistoricoPaciente(data || []); setErroHist(!!error); setCarregandoHist(false) }
    })()
    return () => { vivo = false }
  }, [selectedPatient, supabase, recargaHist])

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
    if (!printWindow) { avisar("Não foi possível abrir o relatório. Libere os pop-ups do navegador.", "erro"); return }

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

    const logosHtml = ["logo_hto", "logo_instituto", "logo_maranhao", "logo_sus"].map(k => { const src = (logos as any)?.[k]; return src ? `<img src="${src}" alt=""/>` : "" }).join("")
    const emissao = format(new Date(), "dd/MM/yyyy 'às' HH:mm")

    // Mesmo papel timbrado do relatório de indicadores (lib/relatorio-dashboard), em A4 paisagem
    const content = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"/><title>Relatório de atendimentos — Exames</title><style>
      @page { size: A4 landscape; margin: 8mm 12mm 12mm; @bottom-right { content: "Página " counter(page) " de " counter(pages); font: 7.5pt "Segoe UI", Arial, sans-serif; color: #475569; } }
      * { box-sizing: border-box; }
      body { font-family: "Segoe UI", Arial, sans-serif; color: #0f172a; margin: 0; font-size: 9pt; line-height: 1.45; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .fixo-topo, .fixo-pe { position: fixed; left: 0; right: 0; } .fixo-topo { top: 0; } .fixo-pe { bottom: 0; }
      .timbre { display: flex; justify-content: space-between; align-items: center; gap: 6mm; height: 21mm; padding-bottom: 3mm; border-bottom: .8mm solid #1e3a8a; }
      .logos { display: flex; gap: 5mm; align-items: center; height: 17mm; } .logos img { max-height: 100%; max-width: 34mm; width: auto; }
      .inst { text-align: right; font-size: 8pt; line-height: 1.45; color: #475569; } .inst b { display: block; font-size: 10.5pt; color: #1e3a8a; }
      .pe { border-top: .3mm solid #94a3b8; padding-top: 2mm; height: 8mm; font-size: 7.3pt; color: #475569; }
      table { border-collapse: collapse; width: 100%; }
      .folha > thead > tr > td, .folha > tfoot > tr > td, .folha > tbody > tr > td { padding: 0; border: 0; } .esp-topo { height: 26mm; } .esp-pe { height: 12mm; }
      .titulo { text-align: center; margin: 1mm 0 5mm; }
      .titulo h1 { margin: 0; font-size: 18pt; line-height: 1.15; color: #1e3a8a; } .titulo p { margin: 1mm 0 0; color: #475569; font-size: 9pt; }
      .indic { table-layout: fixed; margin-bottom: 4mm; border-top: .35mm solid #1e3a8a; border-bottom: .35mm solid #1e3a8a; background: #f4f7fd; }
      .indic td { border-left: .2mm solid #cbd5e1; text-align: center; padding: 1.8mm 1.5mm; } .indic td:first-child { border-left: 0; }
      .indic b { display: block; font-size: 15pt; line-height: 1.15; color: #1e3a8a; } .indic span { display: block; font-size: 7.5pt; color: #334155; }
      .lista { table-layout: fixed; font-size: 8pt; line-height: 1.35; }
      .lista th { text-align: left; font-size: 7.5pt; text-transform: uppercase; letter-spacing: .5px; color: #475569; font-weight: 700; padding: 1.6mm; border-bottom: .35mm solid #0f172a; }
      .lista td { padding: 1.3mm 1.6mm; border-bottom: .2mm solid #d7dee9; vertical-align: top; word-break: break-word; }
      .lista tr { break-inside: avoid; }
      .nome { font-weight: 700; text-transform: uppercase; }
      .doc { font-size: 7.5pt; font-variant-numeric: tabular-nums; color: #334155; } .doc i { font-style: normal; color: #64748b; }
      .exame { font-weight: 700; text-transform: uppercase; } .tipo { color: #475569; font-size: 7.3pt; text-transform: uppercase; }
      .quando { white-space: nowrap; font-weight: 700; } .quando small { display: block; color: #475569; font-weight: 600; }
      .vazio { color: #94a3b8; }
      .nota { margin-top: 3mm; font-size: 8pt; color: #475569; }
      .assinaturas { display: grid; grid-template-columns: 1fr 1fr; gap: 30mm; margin-top: 14mm; break-inside: avoid; } .assinaturas div { border-top: .25mm solid #0f172a; padding-top: 2mm; text-align: center; font-size: 8pt; }
      @media screen { html { background: #e2e8f0; } body { width: 297mm; margin: 8mm auto; padding: 10mm 12mm; background: #fff; box-shadow: 0 2px 16px rgba(15,23,42,.18); display: flex; flex-direction: column; } .fixo-topo, .fixo-pe { position: static; } .esp-topo, .esp-pe { height: 0; } .fixo-topo { margin-bottom: 8mm; } .fixo-pe { margin-top: 10mm; order: 9; } }
    </style></head><body>
      <div class="fixo-topo"><div class="timbre"><div class="logos">${logosHtml}</div><div class="inst"><b>Hospital de Traumatologia e Ortopedia — Caxias</b>Ambulatório Digital<br/>Atendimento pelo SUS</div></div></div>
      <table class="folha"><thead><tr><td><div class="esp-topo"></div></td></tr></thead><tfoot><tr><td><div class="esp-pe"></div></td></tr></tfoot><tbody><tr><td>
        <div class="titulo"><h1>Relatório de atendimentos — Exames</h1><p>Período de ${format(parseISO(startDate), "dd/MM/yyyy")} a ${format(parseISO(endDate), "dd/MM/yyyy")}</p></div>
        <table class="indic"><tbody><tr>
          <td><b>${validos.length}</b><span>Exames</span></td>
          <td><b>${pacs}</b><span>Pacientes</span></td>
          <td><b>${fin}</b><span>Finalizados</span></td>
          <td><b>${fal}</b><span>Faltas (${abs}%)</span></td>
        </tr></tbody></table>
        <table class="lista">
          <thead>
            <tr>
              <th style="width:23%">Paciente</th>
              <th style="width:17%">Documentos</th>
              <th style="width:22%">Exame</th>
              <th style="width:9%">Data e hora</th>
              <th style="width:10%">Chave SISREG</th>
              <th style="width:10%">Atendente</th>
              <th style="width:9%">Situação</th>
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
                <td>${esc(ROTULO[appt.status] || appt.status)}</td>
              </tr>`
            }).join("")}
          </tbody>
        </table>
        <p class="nota">${linhas.length} ${linhas.length === 1 ? "registro listado" : "registros listados"}.${filtros ? ` Filtros aplicados: ${esc(filtros)}.` : ""}</p>
        <div class="assinaturas"><div>${esc(user?.name || "")}<br/>Responsável pela emissão</div><div><br/>Direção</div></div>
      </td></tr></tbody></table>
      <div class="fixo-pe"><div class="pe">Hospital de Traumatologia e Ortopedia — Caxias · Documento gerado pelo Ambulatório Digital em ${emissao}</div></div>
      <script>window.onload = function () { setTimeout(function () { window.print(); }, 600); };</script>
    </body></html>`
    printWindow.document.write(content)
    printWindow.document.close()
  }

  const ROTULO: Record<string, string> = { agendado: "Agendado", presente: "Aguardando", realizando: "Realizando", finalizado: "Finalizado", falta: "Falta", cancelado: "Cancelado" }
  const COR: Record<string, { tom: "info" | "atencao" | "marca" | "sucesso" | "perigo" | "neutro"; icone: any }> = {
    agendado: { tom: "info", icone: Calendar },
    presente: { tom: "atencao", icone: Clock },
    realizando: { tom: "marca", icone: Activity },
    finalizado: { tom: "sucesso", icone: CheckCircle2 },
    falta: { tom: "perigo", icone: UserX },
    cancelado: { tom: "neutro", icone: Ban },
  }
  const corDe = (st: string) => COR[st] || { icone: Activity }
  const situacaoDe = (st: string) => ({ rotulo: ROTULO[st] || st, tom: COR[st]?.tom ?? ("neutro" as const) })
  const chaveDe = (a: any) => (a.chave_sisreg && !a.chave_sisreg.includes("IMPORT_SISREG")) ? a.chave_sisreg : null
  const horaDe = (a: any) => String(a.exam_time || "").slice(0, 5)
  // Agendamentos antigos gravaram o texto "LOGADO" em vez do nome de quem agendou
  const atendente = (n?: string | null) => (!n ? "Sistema" : n.trim().toUpperCase() === "LOGADO" ? <span className="text-muted-foreground normal-case">Não registrado</span> : n)
  const filtrosAtivos = selectedProcedures.length > 0 || selectedTypes.length > 0 || selectedStatuses.length > 0 || !!searchTerm || !!selectedReceptionist

  const limparFiltros = () => { setSelectedProcedures([]); setSelectedTypes([]); setSelectedStatuses([]); setSearchTerm(""); setSelectedReceptionist("") }

  return (
    <div className="space-y-4 pb-12">
      <CabecalhoPagina icon={ICONES.historico} titulo="Histórico de exames"
        meio={erroCarga ? undefined : <FaixaStatus titulo="Resumo do período" className="xl:[&>div]:flex" itens={[
          { rotulo: "Exames", valor: resumo.exames.toLocaleString("pt-BR"), detalhe: "no período e filtros", icon: ClipboardList },
          { rotulo: "Pacientes", valor: resumo.pacientes.toLocaleString("pt-BR"), detalhe: "atendidos ou agendados", icon: Users },
          { rotulo: "Finalizados", valor: resumo.finalizados.toLocaleString("pt-BR"), detalhe: "exames realizados", icon: CheckCircle2 },
          { rotulo: "Faltas", valor: resumo.faltas.toLocaleString("pt-BR"), detalhe: `${resumo.abs}% de absenteísmo`, icon: UserX },
        ]} />}
        acoes={
          <Button variant="outline" onClick={generateRelatorioPDF} disabled={loading || erroCarga} className="h-9 rounded-lg border-input gap-2">
            <Download aria-hidden className="h-4 w-4" /> Exportar relatório
          </Button>
        } />

      {/* LISTAGEM: busca e filtros no cabeçalho do cartão */}
      <Cartao icon={ICONES.historico} titulo="Registros"
        detalhe={erroCarga || loading ? undefined : `${filteredAppointments.length.toLocaleString("pt-BR")} ${filteredAppointments.length === 1 ? "registro" : "registros"} no período`}
        acoes={<>
          <div role="group" aria-label="Período" className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <label className="flex items-center gap-2 text-sm font-medium text-secondary-foreground">Início
              <Input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="h-10 w-40 bg-card rounded-full text-sm" />
            </label>
            <label className="flex items-center gap-2 text-sm font-medium text-secondary-foreground">Fim
              <Input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className="h-10 w-40 bg-card rounded-full text-sm" />
            </label>
          </div>
          <BuscaPilula rotulo="Busca" placeholder="Nome, CPF ou cartão SUS" valor={searchTerm} onChange={setSearchTerm} className="sm:max-w-sm" />
          {filtrosAtivos && (
            <Button variant="ghost" onClick={limparFiltros} className="h-10 gap-1.5">
              <Trash2 aria-hidden className="h-4 w-4" /> Limpar filtros
            </Button>
          )}
        </>}
        filtros={<div className="w-full space-y-3">
          <div className="flex flex-wrap gap-2">
            {Object.keys(ROTULO).filter(st => contagemStatus[st] || selectedStatuses.includes(st)).map(st => {
              const Icone = corDe(st).icone
              return (
                <Pilula key={st} ativa={selectedStatuses.includes(st)} onClick={() => setSelectedStatuses(l => l.includes(st) ? l.filter(x => x !== st) : [...l, st])}>
                  <Icone aria-hidden className="h-4 w-4" />{ROTULO[st]}<span className="tabular-nums text-xs">{contagemStatus[st] || 0}</span>
                </Pilula>
              )
            })}
          </div>
          <div className="grid sm:grid-cols-3 gap-3 items-end">
            <MultiSelect label="Procedimento" options={availableProcedures} selected={selectedProcedures} onChange={setSelectedProcedures} icon={Activity} />
            <MultiSelect label="Exame / tipo" options={availableTypes} selected={selectedTypes} onChange={setSelectedTypes} icon={Search} />
            {receptionists.length > 0 && (
              <select aria-label="Atendente" value={selectedReceptionist} onChange={e => setSelectedReceptionist(e.target.value)} className={cn(campoSelect, "h-10 rounded-full w-full max-w-none")}>
                <option value="">Todos os atendentes</option>
                {receptionists.map(r => <option key={r} value={r}>{r}</option>)}
              </select>
            )}
          </div>
        </div>}>
          <Listagem<any>
            className={LISTA_NO_CARTAO}
            rotulo="Histórico de exames"
            itens={filteredAppointments}
            chave={a => a.id}
            nome={a => a.patient_name}
            meta={a => [a.cpf && `CPF ${maskCPF(a.cpf)}`, a.sus && `SUS ${maskCNS(a.sus)}`].filter(Boolean).join(" · ") || "Sem documento"}
            ordenarPorNome
            colunas={[
              { id: "data", titulo: "Data e hora", valor: a => `${a.exam_date} ${a.exam_time || ""}`, celula: a => (
                <><span className="font-semibold">{format(parseISO(a.exam_date), "dd/MM/yyyy")} {horaDe(a)}</span><span className="block text-xs text-muted-foreground">{format(parseISO(a.exam_date), "EEEE", { locale: ptBR })}</span></>
              ) },
              { id: "exame", titulo: "Exame", valor: a => a.procedure_name, celula: a => <><span className="font-medium">{a.procedure_name}</span>{a.exam_type && <span className="block text-xs text-muted-foreground">{a.exam_type}</span>}</> },
              { id: "atendente", titulo: "Atendente", prioridade: 2, celula: a => atendente(a.receptionist_name) },
              { id: "sisreg", titulo: "Chave SISREG", prioridade: 3, celula: a => chaveDe(a) || <span className="text-muted-foreground">-</span> },
            ]}
            status={a => situacaoDe(a.status)}
            onAbrir={a => setSelectedPatient(a)}
            selecionado={selectedPatient?.id}
            porPagina={50}
            chaveFiltro={[searchTerm, selectedProcedures, selectedTypes, selectedStatuses, selectedReceptionist, startDate, endDate].join("|")}
            carregando={loading}
            erro={erroCarga}
            onTentarNovamente={loadAppointments}
            vazio={{
              titulo: "Nenhum registro encontrado",
              dica: "Mude o período ou limpe os filtros.",
              filtros: [
                ...(searchTerm ? [`Busca: ${searchTerm}`] : []),
                ...selectedStatuses.map(st => ROTULO[st] || st),
                ...selectedProcedures, ...selectedTypes,
                ...(selectedReceptionist ? [`Atendente: ${selectedReceptionist}`] : []),
              ],
              acao: filtrosAtivos ? { rotulo: "Limpar filtros", onClick: limparFiltros } : undefined,
            }}
          />
      </Cartao>

      {/* DETALHE DO PACIENTE EM TELA INTEIRA */}
      <Sheet open={!!selectedPatient} onOpenChange={(open) => !open && setSelectedPatient(null)}>
        <SheetContent side="right" className={POPUP}>
          <SheetHeader className="px-5 py-4 pr-12 border-b shrink-0 space-y-1">
            <SheetTitle className="text-xl font-semibold leading-tight">{selectedPatient?.patient_name}</SheetTitle>
            <SheetDescription className="text-sm">
              {carregandoHist ? "Carregando histórico..." : `${historicoPaciente.length} ${historicoPaciente.length === 1 ? "exame" : "exames"} no histórico completo`}
            </SheetDescription>
          </SheetHeader>

          <section className="flex-1 min-h-0 overflow-y-auto">
            <div className="mx-auto max-w-6xl p-4 sm:p-5 grid grid-cols-12 gap-5 items-start">
              <dl className="col-span-12 lg:col-span-3 bg-card p-5 rounded-3xl border border-border/60 grid grid-cols-2 lg:grid-cols-1 gap-4 lg:sticky lg:top-5">
                <div>
                  <dt className="text-xs text-muted-foreground">CPF</dt>
                  <dd className="text-sm font-medium">{selectedPatient?.cpf ? maskCPF(selectedPatient.cpf) : "Não informado"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Cartão SUS</dt>
                  <dd className="text-sm font-medium">{selectedPatient?.sus ? maskCNS(selectedPatient.sus) : "Não informado"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Município</dt>
                  <dd className="text-sm font-medium">{[selectedPatient?.municipio, selectedPatient?.estado].filter(Boolean).join(" / ") || "Não informado"}</dd>
                </div>
              </dl>

              <div className="col-span-12 lg:col-span-9 min-w-0 space-y-3">
                <h3 className="text-base font-semibold">Todos os exames deste paciente</h3>
                <Listagem<any>
                  rotulo="Exames deste paciente"
                  tituloNome="Exame"
                  itens={historicoPaciente}
                  chave={x => x.id}
                  nome={x => x.procedure_name}
                  meta={x => x.exam_type}
                  colunas={[
                    { id: "data", titulo: "Data", celula: x => format(parseISO(x.exam_date), "dd/MM/yyyy") },
                    { id: "hora", titulo: "Horário", celula: x => horaDe(x) },
                    { id: "atendente", titulo: "Atendente", celula: x => atendente(x.receptionist_name) },
                    { id: "sisreg", titulo: "Chave SISREG", celula: x => chaveDe(x) || "-" },
                    { id: "resultado", titulo: "Resultado", celula: x => x.result_delivered ? <span className="inline-flex items-center gap-1 text-emerald-700"><CheckCircle2 aria-hidden className="h-3.5 w-3.5" />Resultado entregue</span> : "-" },
                  ]}
                  status={x => situacaoDe(x.status)}
                  carregando={carregandoHist}
                  erro={erroHist}
                  onTentarNovamente={() => setRecargaHist(n => n + 1)}
                  alturaMaxima={null}
                  vazio={{ titulo: "Nenhum exame encontrado." }}
                />
              </div>
            </div>
          </section>
        </SheetContent>
      </Sheet>
    </div>
  )
}
