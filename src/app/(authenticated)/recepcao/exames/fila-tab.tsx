"use client"

import { useState, useEffect, useMemo } from "react"
import { createBrowserClient } from "@supabase/ssr"
import { 
  Play, Users, Loader2, 
  Clock, Printer, Trash2, CheckCircle2, X,
  Edit2, UserMinus, RotateCcw, Volume2, MonitorPlay, Zap, Hourglass
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { format, parseISO, differenceInYears, differenceInMinutes } from "date-fns"
import { cn } from "@/lib/utils"
import { ehPacienteTeste } from "@/lib/paciente-teste"
import { useAuth } from "@/lib/auth-context"

import { avisar, confirmar } from "@/lib/feedback"
// --------- Types ---------
type FilaItem = {
  id: string
  patient_name: string
  cpf?: string | null
  procedure_name: string
  exam_type: string
  status: string
  arrival_time: string | null
  birth_date: string | null
  priority: string
  chave_sisreg: string | null
}

type GroupedFilaItem = {
  patient_name: string
  cpf?: string | null
  arrival_time: string | null
  birth_date: string | null
  priority: string
  ids: string[]
  procedures: { id: string; name: string; type: string; status: string }[]
  status: string // Overall status (representative)
}

function getParentCategory(name: string): string {
  if (!name) return "OUTROS"
  const n = name.toUpperCase()
  if (n.includes("TOMOGRAFIA") || n.includes("ANGIOTOMOGRAFIA") || n.includes("ANGIO TC")) return "TOMOGRAFIA"
  if (n.includes("RAIO X") || n.includes("RX") || n.includes("RAIO-X")) return "RAIO X"
  if (n.includes("ULTRASSONOGRAFIA") || n.includes("USG") || n.includes("ECOGRAFIA") || n.includes("DOppler")) return "ULTRASSONOGRAFIA"
  if (n.includes("MAMOGRAFIA")) return "MAMOGRAFIA"
  if (n.includes("ELETROCARDIOGRAMA") || n.includes("ECG")) return "ELETROCARDIOGRAMA"
  if (n.includes("LABORATORIAI") || n.includes("SANGUE") || n.includes("URINA") || n.includes("BIOQUIMICA")) return "LABORATORIAIS"
  return "OUTROS"
}

// Nome curto exibido e falado no Painel de Chamada para cada tipo de exame
const NOME_NO_PAINEL: Record<string, string> = {
  "TOMOGRAFIA": "TOMOGRAFIA",
  "RAIO X": "RAIO X",
  "ULTRASSONOGRAFIA": "ULTRASSOM",
  "MAMOGRAFIA": "MAMOGRAFIA",
  "ELETROCARDIOGRAMA": "ELETROCARDIOGRAMA",
  "LABORATORIAIS": "LABORATÓRIO",
}

export default function FilaTab() {
  const [loading, setLoading] = useState(true)
  const [allData, setAllData] = useState<FilaItem[]>([])
  const [appointments, setAppointments] = useState<Record<string, GroupedFilaItem[]>>({})
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0])
  const { logos, user } = useAuth()
  const [callingKey, setCallingKey] = useState<string | null>(null)
  const [filtro, setFiltro] = useState<"todos" | "presente" | "realizando" | "finalizado" | "falta">("todos")
  const [agora, setAgora] = useState(() => new Date())
  useEffect(() => { const t = setInterval(() => setAgora(new Date()), 30000); return () => clearInterval(t) }, [])

  const supabase = useMemo(() => createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  ), [])

  useEffect(() => { loadData() }, [selectedDate])

  async function loadData() {
    try {
      setLoading(true)
      const { data, error } = await supabase
        .from("exam_appointments")
        .select("*")
        .eq("exam_date", selectedDate)
        .in("status", ["presente", "realizando", "finalizado", "falta"])
        .order("arrival_time", { ascending: true })

      if (error) throw error

      setAllData(data || [])

      // Grouping Logic: 
      // 1. By Normalized Category
      // 2. Inside Category, by Patient (Name + Arrival Time)
      const categoryGroups: Record<string, GroupedFilaItem[]> = {}

      const rawItems = (data || []) as FilaItem[]
      
      const processedCategoryGroups: Record<string, Record<string, GroupedFilaItem>> = {}

      rawItems.forEach(item => {
        const cat = getParentCategory(item.procedure_name)
        const patientKey = `${item.patient_name}-${item.arrival_time}`

        if (!processedCategoryGroups[cat]) processedCategoryGroups[cat] = {}
        
        if (!processedCategoryGroups[cat][patientKey]) {
          processedCategoryGroups[cat][patientKey] = {
            patient_name: item.patient_name,
            cpf: item.cpf,
            arrival_time: item.arrival_time,
            birth_date: item.birth_date,
            priority: item.priority,
            ids: [item.id],
            procedures: [{ id: item.id, name: item.procedure_name, type: item.exam_type, status: item.status }],
            status: item.status
          }
        } else {
          processedCategoryGroups[cat][patientKey].ids.push(item.id)
          processedCategoryGroups[cat][patientKey].procedures.push({ 
            id: item.id, 
            name: item.procedure_name, 
            type: item.exam_type, 
            status: item.status 
          })
          // Priority handling - if any is priority, the whole group is
          if (item.priority !== 'Sem Prioridade') processedCategoryGroups[cat][patientKey].priority = item.priority

          // Status handling - priority: realizando > presente > finalizado/falta
          const s = item.status
          const currentS = processedCategoryGroups[cat][patientKey].status
          if (s === 'realizando') processedCategoryGroups[cat][patientKey].status = 'realizando'
          else if (s === 'presente' && currentS !== 'realizando') processedCategoryGroups[cat][patientKey].status = 'presente'
          // else stay as is
        }
      })

      // Convert back to arrays
      Object.keys(processedCategoryGroups).forEach(cat => {
        categoryGroups[cat] = Object.values(processedCategoryGroups[cat])
      })

      setAppointments(categoryGroups)
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  async function updateStatus(ids: string[], newStatus: string) {
    try {
      const { error } = await supabase.from("exam_appointments").update({ status: newStatus }).in("id", ids)
      if (error) throw error
      loadData()
    } catch (err) {
      console.error(err)
      avisar("Erro ao atualizar status")
    }
  }

  // Envia a chamada para o painel (/painel). Se for a primeira chamada,
  // também muda o status do paciente para "realizando".
  async function chamarPaciente(group: GroupedFilaItem, isRecall: boolean) {
    const key = `${group.patient_name}-${group.arrival_time}`
    setCallingKey(key)
    try {
      // No painel aparece só o tipo de exame (ex.: "ULTRASSOM"), sem a especificação
      const exames = Array.from(new Set(
        group.procedures.map(p => {
          const cat = getParentCategory(p.name)
          return cat === "OUTROS" ? (p.name || "EXAME").toUpperCase() : (NOME_NO_PAINEL[cat] || cat)
        })
      )).join(" • ")

      const { error: callError } = await supabase.from("chamadas").insert({
        tipo: "exame",
        paciente: group.patient_name.toUpperCase(),
        exame: exames,
        referencia_ids: group.ids,
        chamado_por: user?.name || null,
      })
      if (callError) {
        console.error(callError)
        avisar("Não foi possível enviar a chamada para o painel. Verifique se a tabela 'chamadas' foi criada no Supabase.")
      }

      if (!isRecall) {
        await updateStatus(group.ids, 'realizando')
      }
    } finally {
      setCallingKey(null)
    }
  }

  async function handleCancel(ids: string[], name: string) {
    if (!(await confirmar(`Remover os procedimentos de ${name} desta fila? Eles retornarão para o status 'agendado'.`))) return
    try {
      await supabase.from("exam_appointments").update({ status: 'agendado', arrival_time: null }).in("id", ids)
      loadData()
    } catch (err) {
      console.error(err)
      avisar("Erro ao cancelar")
    }
  }

  const generateRelatorio = () => {
    const printWindow = window.open('', '_blank')
    if (!printWindow) return

    const logosHtml = `
      <div style="display:flex; align-items:center; gap:16px; margin-bottom:8px;">
        ${logos?.logo_hto ? `<img src="${logos.logo_hto}" style="height:56px; object-fit:contain;" />` : ""}
        ${logos?.logo_instituto ? `<img src="${logos.logo_instituto}" style="height:56px; object-fit:contain;" />` : ""}
        ${logos?.logo_maranhao ? `<img src="${logos.logo_maranhao}" style="height:56px; object-fit:contain;" />` : ""}
        ${logos?.logo_sus ? `<img src="${logos.logo_sus}" style="height:56px; object-fit:contain;" />` : ""}
      </div>
    `

    const content = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Fila de Atendimento - ${format(parseISO(selectedDate), 'dd/MM/yyyy')}</title>
        <style>
          @page { size: A4; margin: 15mm; }
          body { font-family: Arial, sans-serif; color: #111; line-height: 1.4; }
          .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #14b8a6; padding-bottom: 8px; margin-bottom: 12px; }
          .title { font-size: 18pt; font-weight: bold; text-transform: uppercase; color: #0f172a; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 10mm; font-size: 8.5pt; }
          th { background: #f0fdf4; border: 1px solid #d1fae5; padding: 2.5mm; font-size: 8.5pt; text-align: left; }
          td { border: 1px solid #e2e8f0; padding: 2.5mm; }
          .badge { padding: 2px 8px; border-radius: 4px; font-size: 7.5pt; font-weight: bold; }
          .presente { background: #fef3c7; color: #92400e; }
          .realizando { background: #dbeafe; color: #1e40af; }
          .finalizado { background: #d1fae5; color: #065f46; }
          .footer { margin-top: 10mm; text-align: center; font-size: 8pt; opacity: 0.5; border-top: 1px solid #ccc; padding-top: 5mm; }
        </style>
      </head>
      <body>
        <div class="header">
          ${logosHtml}
          <div>
            <div class="title">Fila de Atendimento</div>
            <div style="font-size:9pt; color:#64748b; margin-top:4px;">Data: ${format(parseISO(selectedDate), 'dd/MM/yyyy')} &nbsp;|&nbsp; Total: ${allData.length} exames</div>
          </div>
        </div>
        <table>
          <thead>
            <tr>
              <th width="8%">Chegada</th>
              <th width="28%">Paciente</th>
              <th width="40%">Procedimentos / Especificações</th>
              <th width="8%">Idade</th>
              <th width="10%">Status</th>
            </tr>
          </thead>
          <tbody>
            ${allData.sort((a,b) => (a.arrival_time || '').localeCompare(b.arrival_time || '')).map(p => {
              const age = p.birth_date ? differenceInYears(new Date(), parseISO(p.birth_date)) : "--"
              return `
              <tr>
                <td style="text-align: center;">${p.arrival_time ? format(new Date(p.arrival_time), 'HH:mm') : '--:--'}</td>
                <td><strong>${p.patient_name}</strong></td>
                <td>${p.procedure_name} ${p.exam_type ? `(${p.exam_type})` : ''}</td>
                <td style="text-align: center;">${age} anos</td>
                <td><span class="badge ${p.status}">${p.status.toUpperCase()}</span></td>
              </tr>`
            }).join('')}
          </tbody>
        </table>
        <div class="footer">HTO Caxias — Sistema de Gestão de Exames — Desenvolvido por Guilherme Santos · Avero Agency</div>
      </body>
      </html>
    `
    printWindow.document.write(content)
    printWindow.document.close()
    printWindow.print()
  }

  if (loading) {
    return (
      <div className="h-96 flex flex-col items-center justify-center gap-4">
        <Loader2 className="h-10 w-10 animate-spin text-teal-500" />
        <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Sincronizando Fila...</p>
      </div>
    )
  }

  const statusBadge = (status: string) => {
    if (status === 'presente') return 'bg-orange-50 text-orange-600 border border-orange-100'
    if (status === 'realizando') return 'bg-blue-50 text-blue-600 border border-blue-100'
    if (status === 'falta') return 'bg-rose-50 text-rose-600 border border-rose-100'
    return 'bg-emerald-50 text-emerald-600 border border-emerald-100'
  }

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-20">
      {/* HEADER */}
      <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          {Object.keys(appointments).length > 0 && (
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
          {([
            { v: "todos", r: "Todos", cor: "slate" },
            { v: "presente", r: "Aguardando", cor: "orange" },
            { v: "realizando", r: "Realizando", cor: "blue" },
            { v: "finalizado", r: "Finalizados", cor: "emerald" },
            { v: "falta", r: "Faltas", cor: "rose" },
          ] as const).map(f => {
            const n = Object.values(appointments).flat().filter(g => f.v === "todos" || g.status === f.v).length
            const ativo = filtro === f.v
            return (
              <button key={f.v} onClick={() => setFiltro(f.v)} aria-pressed={ativo}
                className={cn("h-9 pl-3.5 pr-2.5 rounded-xl text-xs font-bold border inline-flex items-center gap-2.5 transition-all",
                  ativo ? "bg-slate-800 border-slate-800 text-white shadow-sm" : "bg-white border-slate-200 text-slate-600 hover:border-slate-300")}>
                {f.r}
                <span className={cn("min-w-6 h-6 px-1.5 rounded-lg grid place-items-center text-[11px] tabular-nums", ativo ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600")}>{n}</span>
              </button>
            )
          })}
        </div>
      )}
        </div>
      </div>

      {/* CONTENT */}
      {Object.keys(appointments).length === 0 ? (
        <div className="bg-white rounded-3xl py-24 text-center border border-slate-100 shadow-sm">
          <div className="flex flex-col items-center gap-4">
            <div className="p-6 bg-slate-50 rounded-3xl border border-slate-200"><Users className="h-10 w-10 text-slate-300" /></div>
            <p className="text-sm font-bold text-slate-600">Nenhum paciente em espera</p>
            <p className="text-xs text-slate-400">Quem chegar na recepção aparece aqui automaticamente.</p>
          </div>
        </div>
      ) : (
        <div className="space-y-8">
          {Object.keys(appointments).sort().map(category => {
            const lista = appointments[category].filter(g => filtro === "todos" || g.status === filtro)
            if (lista.length === 0) return null
            const naFila = appointments[category].filter(g => g.status === "presente" && !ehPacienteTeste(g.patient_name, g.cpf)).length
            return (
            <section key={category} className="space-y-3">
              {/* Categoria */}
              <div className="flex items-center gap-3 px-1">
                <div className="relative shrink-0">
                  <div className="h-2.5 w-2.5 rounded-full bg-purple-500" />
                  <div className="absolute inset-0 h-2.5 w-2.5 rounded-full bg-purple-500 animate-ping opacity-60" />
                </div>
                <h3 className="text-base font-bold text-purple-700 tracking-[0.18em] uppercase">{category}</h3>
                <div className="h-px flex-1 bg-gradient-to-r from-purple-100 to-transparent" />
                <span className="text-xs font-semibold text-slate-500 tabular-nums">
                  {lista.filter(g => !ehPacienteTeste(g.patient_name, g.cpf)).length} {lista.filter(g => !ehPacienteTeste(g.patient_name, g.cpf)).length === 1 ? "paciente" : "pacientes"}{naFila > 0 && <> · <b className="text-orange-600">{naFila} aguardando</b></>}
                </span>
              </div>

              {/* Lista */}
              <div className="bg-white rounded-3xl overflow-hidden border border-slate-200/70 shadow-sm">
                <div className="hidden lg:grid grid-cols-[3rem_5.5rem_minmax(0,1.6fr)_minmax(0,1.6fr)_9rem_auto] gap-4 px-6 py-3 bg-slate-50 border-b border-slate-100 text-[10px] font-bold uppercase tracking-widest text-slate-500">
                  <span className="text-center">Nº</span><span>Chegada</span><span>Paciente</span><span>Exames</span><span>Situação</span><span className="text-right pr-2">Ações</span>
                </div>
                <ul className="divide-y divide-slate-100">
                  {lista.map((group, pos) => {
                    const age = group.birth_date ? differenceInYears(new Date(), parseISO(group.birth_date)) : null
                    const chegada = group.arrival_time ? new Date(group.arrival_time) : null
                    const espera = chegada && ['presente', 'realizando'].includes(group.status) ? Math.max(0, differenceInMinutes(agora, chegada)) : null
                    const prio = group.priority !== 'Sem Prioridade'
                    const encerrado = group.status === 'finalizado'
                    const cor = {
                      presente: { faixa: "bg-orange-400", pill: "bg-orange-50 text-orange-700 border-orange-200", ponto: "bg-orange-500", rotulo: "Aguardando" },
                      realizando: { faixa: "bg-blue-500", pill: "bg-blue-50 text-blue-700 border-blue-200", ponto: "bg-blue-500 animate-pulse", rotulo: "Realizando" },
                      falta: { faixa: "bg-rose-400", pill: "bg-rose-50 text-rose-700 border-rose-200", ponto: "bg-rose-500", rotulo: "Falta" },
                      finalizado: { faixa: "bg-emerald-400", pill: "bg-emerald-50 text-emerald-700 border-emerald-200", ponto: "bg-emerald-500", rotulo: "Finalizado" },
                    }[group.status] || { faixa: "bg-slate-300", pill: "bg-slate-50 text-slate-600 border-slate-200", ponto: "bg-slate-400", rotulo: group.status }
                    return (
                      <li key={`${group.patient_name}-${group.arrival_time}`}
                        className={cn("relative grid grid-cols-1 lg:grid-cols-[3rem_5.5rem_minmax(0,1.6fr)_minmax(0,1.6fr)_9rem_auto] gap-x-4 gap-y-3 items-center pl-6 pr-6 py-4 hover:bg-slate-50/70 transition-colors", encerrado && "opacity-60")}>
                        <span className={cn("absolute left-0 top-0 bottom-0 w-1.5", cor.faixa)} />

                        <span className="hidden lg:grid h-9 w-9 mx-auto rounded-xl bg-slate-100 text-slate-600 place-items-center text-xs font-bold tabular-nums">{pos + 1}</span>

                        <div>
                          <p className="text-sm font-bold text-slate-800 tabular-nums">{chegada ? format(chegada, 'HH:mm') : '--:--'}</p>
                          {espera !== null && (
                            <p className={cn("mt-0.5 text-[10px] font-bold inline-flex items-center gap-1", espera >= 30 ? "text-red-600" : espera >= 15 ? "text-amber-600" : "text-slate-400")}>
                              <Hourglass className="h-3 w-3" /> {espera < 60 ? `${espera} min` : `${Math.floor(espera / 60)}h${String(espera % 60).padStart(2, '0')}`}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-3.5 min-w-0">
                          <div className="min-w-0">
                            <p className="font-bold text-slate-800 text-sm uppercase tracking-tight leading-tight truncate">{group.patient_name}</p>
                            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500">
                              {age !== null && <span className="font-semibold">{age} anos</span>}
                              {prio
                                ? <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-orange-500 text-white text-[10px] font-bold"><Zap className="h-3 w-3" />{group.priority}</span>
                                : <span className="text-slate-400">Atendimento normal</span>}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-1.5 min-w-0">
                          {group.procedures.map(p => (
                            <span key={p.id} className="inline-flex flex-col px-2.5 py-1.5 rounded-xl bg-teal-50/70 border border-teal-100">
                              <span className="text-[11px] font-bold text-teal-800 uppercase leading-tight">{p.name}</span>
                              <span className="text-[9px] font-semibold text-teal-600/80 uppercase tracking-wide">{p.type || 'Especificação geral'}</span>
                            </span>
                          ))}
                        </div>

                        <div>
                          <span className={cn("inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-[11px] font-bold", cor.pill)}>
                            <span className={cn("h-2 w-2 rounded-full", cor.ponto)} />{cor.rotulo}
                          </span>
                        </div>

                        <div className="flex items-center justify-start lg:justify-end gap-1.5">
                              {['presente', 'falta'].includes(group.status) && (
                                <>
                                  <button
                                    onClick={() => chamarPaciente(group, false)}
                                    disabled={callingKey === `${group.patient_name}-${group.arrival_time}`}
                                    title="Chamar Paciente no Painel"
                                    className="h-9 px-4 bg-teal-500 hover:bg-teal-600 disabled:opacity-60 text-white rounded-xl text-[9px] font-bold uppercase tracking-widest transition-all shadow-sm flex items-center gap-2"
                                  >
                                    {callingKey === `${group.patient_name}-${group.arrival_time}`
                                      ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                      : <Play className="h-3.5 w-3.5" />} Chamada
                                  </button>
                                  {group.status === 'presente' && (
                                    <button
                                      onClick={() => updateStatus(group.ids, 'falta')}
                                      title="Marcar Falta"
                                      className="h-9 w-9 flex items-center justify-center bg-rose-50 text-rose-500 hover:bg-rose-500 hover:text-white rounded-xl transition-all border border-rose-100 shadow-sm"
                                    >
                                      <UserMinus className="h-4 w-4" />
                                    </button>
                                  )}
                                </>
                              )}
                              
                              {group.status === 'realizando' && (
                                <>
                                  <button
                                    onClick={() => updateStatus(group.ids, 'finalizado')}
                                    title="Finalizar Atendimento"
                                    className="h-9 px-4 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-[9px] font-bold uppercase tracking-widest transition-all shadow-sm flex items-center gap-2"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" /> Finalizar
                                  </button>
                                  <button
                                    onClick={() => chamarPaciente(group, true)}
                                    disabled={callingKey === `${group.patient_name}-${group.arrival_time}`}
                                    title="Rechamar no Painel"
                                    className="h-9 w-9 flex items-center justify-center bg-teal-50 text-teal-600 hover:bg-teal-500 hover:text-white disabled:opacity-60 rounded-xl transition-all border border-teal-100 shadow-sm"
                                  >
                                    {callingKey === `${group.patient_name}-${group.arrival_time}`
                                      ? <Loader2 className="h-4 w-4 animate-spin" />
                                      : <Volume2 className="h-4 w-4" />}
                                  </button>
                                  <button
                                    onClick={() => updateStatus(group.ids, 'presente')}
                                    title="Voltar para Espera"
                                    className="h-9 w-9 flex items-center justify-center bg-slate-100 text-slate-500 hover:bg-slate-200 rounded-xl transition-all border border-slate-200 shadow-sm"
                                  >
                                    <RotateCcw className="h-4 w-4" />
                                  </button>
                                </>
                              )}

                              {['finalizado', 'falta'].includes(group.status) && (
                                <button
                                  onClick={() => updateStatus(group.ids, 'presente')}
                                  title="Reabrir / Voltar para Fila"
                                  className="h-9 w-9 flex items-center justify-center bg-slate-100 text-slate-500 hover:bg-slate-200 rounded-xl transition-all border border-slate-200 shadow-sm"
                                >
                                  <RotateCcw className="h-4 w-4" />
                                </button>
                              )}

                              <button
                                onClick={() => handleCancel(group.ids, group.patient_name)}
                                title="Remover da Fila (Enviado por engano)"
                                className="h-9 w-9 flex items-center justify-center text-slate-300 hover:bg-slate-50 hover:text-amber-600 rounded-xl transition-all border border-transparent hover:border-amber-100"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </div>
                      </li>
                    )
                  })}
                </ul>
              </div>
            </section>
            )
          })}
        </div>
      )}
    </div>
  )
}
