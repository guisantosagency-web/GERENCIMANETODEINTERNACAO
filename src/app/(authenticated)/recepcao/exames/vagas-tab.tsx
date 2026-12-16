"use client"
import { useState, useEffect, useMemo } from "react"
import { createPortal } from "react-dom"
import { createBrowserClient } from "@supabase/ssr"
import {
  Calendar as CalendarIcon, Save, Search, Trash2, Settings2, Loader2,
  Pencil, Check, X, CheckCircle2, CalendarPlus, FlaskConical
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { format, addDays, endOfWeek, eachDayOfInterval, isSameDay, startOfDay } from "date-fns"
import { ptBR } from "date-fns/locale"
import { Calendar } from "@/components/ui/calendar"
import { ExamManagerModal } from "@/components/exam-manager-modal"
import { cn } from "@/lib/utils"

import { avisar, confirmar } from "@/lib/feedback"

const FALLBACK_SLOT_PROCEDURES = [
  "Ultrassom",
  "Ecocardiograma",
  "Tomografia",
  "Tomografia com Contraste",
  "Laboratoriais",
  "Raio X",
  "Eletrocardiograma"
]

function Passo({ n, titulo, detalhe, children }: { n: number; titulo: string; detalhe?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex items-center gap-3">
        <span className="h-7 w-7 rounded-full bg-teal-600 text-white grid place-items-center text-xs font-bold shrink-0">{n}</span>
        <div>
          <h3 className="text-sm font-bold text-slate-800 leading-tight">{titulo}</h3>
          {detalhe && <p className="text-[11px] text-slate-400 font-medium">{detalhe}</p>}
        </div>
      </div>
      {children}
    </section>
  )
}

export default function VagasTab() {
  const [date, setDate] = useState<Date>(new Date())                       // dia do monitor
  const [selectedDates, setSelectedDates] = useState<Date[]>([])
  const [slots, setSlots] = useState<any[]>([])
  const [agendados, setAgendados] = useState<Record<string, number>>({})
  const [isLoading, setIsLoading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [dynamicProcedures, setDynamicProcedures] = useState<string[]>(FALLBACK_SLOT_PROCEDURES)
  const [procsSel, setProcsSel] = useState<string[]>([])
  const [filtroProc, setFiltroProc] = useState("")
  const [newTotalSlots, setNewTotalSlots] = useState("")
  const [editando, setEditando] = useState(false)
  const [sucesso, setSucesso] = useState<null | { procs: string[]; dias: Date[]; vagas: number }>(null)
  const [isManagerOpen, setIsManagerOpen] = useState(false)
  const [montado, setMontado] = useState(false)
  useEffect(() => setMontado(true), [])

  const supabase = useMemo(() => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!), [])

  const loadProcedures = async () => {
    const { data } = await supabase.from("exam_procedures_list").select("name")
    if (data && data.length > 0) {
      const names = data.map((p: any) => p.name)
      setDynamicProcedures(Array.from(new Set([...names, ...FALLBACK_SLOT_PROCEDURES])))
    }
  }

  const loadSlots = async () => {
    setIsLoading(true)
    try {
      const dateStr = format(date, "yyyy-MM-dd")
      const [{ data: sl, error }, { data: ap }] = await Promise.all([
        supabase.from("exam_slots").select("*").eq("exam_date", dateStr),
        supabase.from("exam_appointments").select("procedure_name").eq("exam_date", dateStr).neq("status", "cancelado").eq("is_encaixe", false).or("exam_type.is.null,exam_type.neq.SISREG"),
      ])
      if (sl && !error) setSlots(sl)
      const cont: Record<string, number> = {}
      ap?.forEach((a: any) => { cont[a.procedure_name] = (cont[a.procedure_name] || 0) + 1 })
      setAgendados(cont)
    } catch (e) {
      console.error(e)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => { loadProcedures() }, [])
  useEffect(() => { loadSlots() }, [date])

  const qtd = parseInt(newTotalSlots || "0", 10) || 0
  const totalRegistros = procsSel.length * selectedDates.length
  const podeSalvar = procsSel.length > 0 && selectedDates.length > 0 && newTotalSlots !== "" && !isSaving

  const procsVisiveis = dynamicProcedures.filter(p => p.toLowerCase().includes(filtroProc.toLowerCase()))
  const alternarProc = (p: string) => setProcsSel(a => (a.includes(p) ? a.filter(x => x !== p) : [...a, p]))
  const alternarTodos = () => setProcsSel(a => (a.length === dynamicProcedures.length ? [] : [...dynamicProcedures]))

  const addDias = (novos: Date[]) =>
    setSelectedDates(a => {
      const todos = [...a]
      novos.forEach(d => { if (!todos.some(x => isSameDay(x, d))) todos.push(startOfDay(d)) })
      return todos.sort((x, y) => x.getTime() - y.getTime())
    })

  const limpar = () => { setProcsSel([]); setSelectedDates([]); setNewTotalSlots(""); setEditando(false); setFiltroProc("") }

  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (!podeSalvar) return
    setIsSaving(true)
    try {
      const inserts = procsSel.flatMap(p =>
        selectedDates.map(d => ({ exam_date: format(d, "yyyy-MM-dd"), procedure_name: p, total_slots: qtd }))
      )

      // Não deixa reduzir as vagas abaixo do que já foi agendado sem avisar
      const datas = inserts.map(i => i.exam_date)
      const { data: jaAgendados } = await supabase.from("exam_appointments").select("exam_date, procedure_name")
        .in("procedure_name", procsSel).in("exam_date", datas).neq("status", "cancelado").eq("is_encaixe", false).or("exam_type.is.null,exam_type.neq.SISREG")
      const ocup: Record<string, number> = {}
      jaAgendados?.forEach((a: any) => { const k = `${a.procedure_name}|${a.exam_date}`; ocup[k] = (ocup[k] || 0) + 1 })
      const acima = inserts.filter(i => (ocup[`${i.procedure_name}|${i.exam_date}`] || 0) > i.total_slots)
      if (acima.length > 0) {
        const exemplo = acima.slice(0, 3).map(i => `${i.procedure_name} em ${format(new Date(i.exam_date + "T00:00:00"), "dd/MM")} (${ocup[`${i.procedure_name}|${i.exam_date}`]} já agendados)`).join("; ")
        if (!(await confirmar(`${acima.length} combinação(ões) ficam com menos vagas do que já está agendado: ${exemplo}. Os agendamentos existentes continuam, mas não entra ninguém novo. Salvar mesmo assim?`))) { setIsSaving(false); return }
      }
      const { error } = await supabase.from("exam_slots").upsert(inserts, { onConflict: "exam_date,procedure_name" })
      if (error) throw error
      setSucesso({ procs: [...procsSel], dias: [...selectedDates], vagas: qtd })
      limpar()
      loadSlots()
    } catch (e) {
      console.error(e)
      avisar("Erro ao salvar vagas.")
    } finally {
      setIsSaving(false)
    }
  }

  const editar = (s: any) => {
    setProcsSel([s.procedure_name])
    setSelectedDates([startOfDay(new Date(s.exam_date + "T00:00:00"))])
    setNewTotalSlots(String(s.total_slots))
    setEditando(true)
    window.scrollTo({ top: 0, behavior: "smooth" })
  }

  const handleDelete = async (s: any) => {
    const ocupadas = agendados[s.procedure_name] || 0
    const msg = ocupadas > 0
      ? `${s.procedure_name} já tem ${ocupadas} agendamento(s) neste dia. Remover o limite não cancela esses agendamentos. Continuar?`
      : `Remover o limite de vagas de ${s.procedure_name} neste dia?`
    if (!(await confirmar(msg))) return
    try {
      await supabase.from("exam_slots").delete().eq("id", s.id)
      loadSlots()
    } catch (e) {
      console.error(e)
    }
  }

  const atalhos = [
    { r: "Hoje", f: () => addDias([new Date()]) },
    { r: "Amanhã", f: () => addDias([addDays(new Date(), 1)]) },
    { r: "Resto da semana", f: () => addDias(eachDayOfInterval({ start: new Date(), end: endOfWeek(new Date(), { weekStartsOn: 1 }) })) },
  ]

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-16">
      {/* Cabeçalho */}
      <div className="bg-white rounded-2xl p-4 md:p-5 shadow-sm border border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 rounded-xl bg-orange-50 text-orange-500 border border-orange-100 grid place-items-center"><CalendarIcon className="h-5 w-5" /></div>
          <div>
            <h2 className="text-base font-bold text-slate-800 leading-tight">Vagas de exames</h2>
            <p className="text-[11px] text-slate-400 font-medium">Defina quantas vagas cada exame tem por dia, para vários exames e dias de uma vez</p>
          </div>
        </div>
        <Button type="button" onClick={() => setIsManagerOpen(true)} className="h-10 px-4 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 font-semibold text-xs gap-2 shadow-none">
          <Settings2 className="h-4 w-4" /> Editar procedimentos
        </Button>
      </div>

      <div className="grid xl:grid-cols-[minmax(0,1fr)_400px] gap-6 items-start">
        {/* FORMULÁRIO */}
        <form onSubmit={handleSave} className={cn("bg-white rounded-3xl border shadow-sm p-6 lg:p-8 space-y-8", editando ? "border-amber-300 ring-4 ring-amber-100" : "border-slate-200/70")}>
          {editando && (
            <div className="flex items-center justify-between gap-3 -mt-2 px-4 py-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-sm font-semibold">
              <span className="flex items-center gap-2"><Pencil className="h-4 w-4" /> Editando vagas existentes</span>
              <button type="button" onClick={limpar} className="text-xs font-bold underline underline-offset-2">Cancelar edição</button>
            </div>
          )}

          <Passo n={1} titulo="Exames" detalhe="Escolha um ou mais procedimentos">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input value={filtroProc} onChange={e => setFiltroProc(e.target.value)} placeholder="Filtrar procedimentos"
                  className="h-11 pl-10 !bg-white border-slate-300 rounded-xl text-sm font-semibold text-slate-800 focus-visible:border-teal-500 focus-visible:ring-4 focus-visible:ring-teal-500/15" />
              </div>
              <button type="button" onClick={alternarTodos} className="h-11 px-4 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50">
                {procsSel.length === dynamicProcedures.length ? "Limpar seleção" : "Selecionar todos"}
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {procsVisiveis.length === 0 && <p className="text-xs text-slate-400 py-2">Nenhum procedimento encontrado.</p>}
              {procsVisiveis.map(p => {
                const on = procsSel.includes(p)
                return (
                  <button type="button" key={p} onClick={() => alternarProc(p)} aria-pressed={on}
                    className={cn("h-10 pl-3 pr-4 rounded-xl border text-xs font-bold uppercase inline-flex items-center gap-2 transition-all",
                      on ? "bg-teal-600 border-teal-600 text-white shadow-sm" : "bg-white border-slate-300 text-slate-700 hover:border-teal-400")}>
                    <span className={cn("h-4 w-4 rounded grid place-items-center border", on ? "bg-white/25 border-white/40" : "border-slate-300")}>{on && <Check className="h-3 w-3" />}</span>
                    {p}
                  </button>
                )
              })}
            </div>
          </Passo>

          <Passo n={2} titulo="Dias" detalhe="Clique nos dias do calendário ou use os atalhos">
            <div className="grid md:grid-cols-[auto_1fr] gap-5 items-start">
              <div className="bg-slate-50 rounded-2xl border border-slate-200 p-2 w-fit">
                <Calendar mode="multiple" disabled={{ before: startOfDay(new Date()) }} selected={selectedDates} onSelect={(d) => setSelectedDates([...(d || [])].sort((a, b) => a.getTime() - b.getTime()))} className="p-2 text-slate-700" locale={ptBR} />
              </div>
              <div className="space-y-3 min-w-0">
                <div className="flex flex-wrap gap-2">
                  {atalhos.map(a => <button type="button" key={a.r} onClick={a.f} className="h-9 px-3.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5"><CalendarPlus className="h-3.5 w-3.5 text-teal-600" />{a.r}</button>)}
                  {selectedDates.length > 0 && <button type="button" onClick={() => setSelectedDates([])} className="h-9 px-3.5 rounded-xl text-xs font-bold text-slate-400 hover:text-rose-600">Limpar dias</button>}
                </div>
                <div className="flex flex-wrap gap-2 p-3 bg-slate-50 rounded-2xl border border-dashed border-slate-300 min-h-[64px] content-start">
                  {selectedDates.length === 0 && <p className="text-xs text-slate-400 m-auto">Nenhum dia selecionado</p>}
                  {selectedDates.map(d => (
                    <span key={d.toISOString()} className="bg-white border border-slate-200 text-slate-800 pl-3 pr-1.5 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-2 shadow-sm">
                      <span><span className="text-teal-600">{format(d, "dd/MM")}</span> <span className="text-slate-400 font-semibold capitalize">{format(d, "EEE", { locale: ptBR })}</span></span>
                      <button type="button" aria-label="Remover dia" onClick={() => setSelectedDates(a => a.filter(x => !isSameDay(x, d)))} className="h-5 w-5 grid place-items-center rounded text-slate-300 hover:bg-rose-50 hover:text-rose-500"><X className="h-3 w-3" /></button>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </Passo>

          <Passo n={3} titulo="Vagas por exame, por dia" detalhe="O mesmo número vale para cada exame e cada dia escolhido">
            <input
              type="number" min={0} inputMode="numeric" value={newTotalSlots} onChange={e => setNewTotalSlots(e.target.value)} placeholder="0"
              className="w-full sm:w-64 h-20 rounded-2xl border-2 border-slate-300 bg-white text-center text-4xl font-bold text-slate-800 outline-none focus:border-teal-500 focus:ring-4 focus:ring-teal-500/15 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
          </Passo>

          {/* Resumo + salvar */}
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-sm text-slate-600 leading-snug">
              {totalRegistros > 0 && newTotalSlots !== ""
                ? <><b className="text-slate-900">{qtd}</b> {qtd === 1 ? "vaga" : "vagas"} × <b className="text-slate-900">{procsSel.length}</b> {procsSel.length === 1 ? "exame" : "exames"} × <b className="text-slate-900">{selectedDates.length}</b> {selectedDates.length === 1 ? "dia" : "dias"} <span className="text-slate-400">= {totalRegistros} {totalRegistros === 1 ? "registro" : "registros"}</span></>
                : <span className="text-slate-400">Escolha exames, dias e a quantidade de vagas.</span>}
            </p>
            <Button type="submit" disabled={!podeSalvar} className="h-12 px-8 rounded-xl bg-teal-500 hover:bg-teal-600 text-white font-bold text-sm gap-2 shadow-sm disabled:opacity-50">
              {isSaving ? <Loader2 className="animate-spin h-5 w-5" /> : <><Save className="h-5 w-5" /> {editando ? "Salvar alterações" : "Aplicar vagas"}</>}
            </Button>
          </div>
        </form>

        {/* MONITOR DO DIA */}
        <aside className="bg-white rounded-3xl border border-slate-200/70 shadow-sm p-5 xl:sticky xl:top-4 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-800">Vagas do dia</h3>
            <p className="text-[11px] text-slate-400 font-medium capitalize">{format(date, "EEEE, dd 'de' MMMM", { locale: ptBR })}</p>
          </div>
          <Input type="date" value={format(date, "yyyy-MM-dd")} onChange={e => e.target.value && setDate(new Date(e.target.value + "T00:00:00"))}
            className="h-11 !bg-white border-slate-300 rounded-xl text-sm font-semibold text-slate-800 focus-visible:border-teal-500 focus-visible:ring-4 focus-visible:ring-teal-500/15" />

          <div className="space-y-3 max-h-[560px] overflow-y-auto pr-1">
            {isLoading ? (
              [1, 2, 3].map(i => <div key={i} className="h-24 animate-pulse bg-slate-100 rounded-2xl" />)
            ) : slots.length === 0 ? (
              <div className="py-12 text-center flex flex-col items-center gap-3">
                <div className="h-14 w-14 rounded-2xl bg-slate-50 border border-slate-200 grid place-items-center"><FlaskConical className="h-6 w-6 text-slate-300" /></div>
                <p className="text-sm font-bold text-slate-600">Nenhuma vaga definida</p>
                <p className="text-xs text-slate-400 max-w-[240px]">Sem vagas definidas, não é possível agendar exames neste dia.</p>
              </div>
            ) : (
              slots.map(s => {
                const ocup = agendados[s.procedure_name] || 0
                const pct = s.total_slots > 0 ? Math.min(100, Math.round((ocup / s.total_slots) * 100)) : 0
                const livres = Math.max(0, s.total_slots - ocup)
                const cheio = s.total_slots > 0 && ocup >= s.total_slots
                return (
                  <div key={s.id} className="p-4 rounded-2xl border border-slate-200 bg-white hover:border-teal-300 transition-colors">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-bold text-slate-800 uppercase text-[13px] leading-tight">{s.procedure_name}</p>
                      <div className="flex items-center gap-1 shrink-0">
                        <button type="button" onClick={() => editar(s)} title="Editar vagas" className="h-8 w-8 grid place-items-center rounded-lg text-slate-400 hover:bg-amber-50 hover:text-amber-600"><Pencil className="h-4 w-4" /></button>
                        <button type="button" onClick={() => handleDelete(s)} title="Remover limite" className="h-8 w-8 grid place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button>
                      </div>
                    </div>
                    <div className="mt-3 flex items-end justify-between">
                      <p className="text-xs text-slate-500"><b className="text-slate-900 text-lg tabular-nums">{ocup}</b> de <b className="text-slate-700">{s.total_slots}</b> ocupadas</p>
                      <span className={cn("px-2.5 py-1 rounded-full text-[10px] font-bold border", cheio ? "bg-rose-50 text-rose-700 border-rose-200" : "bg-teal-50 text-teal-700 border-teal-100")}>{cheio ? "Esgotado" : `${livres} livres`}</span>
                    </div>
                    <div className="mt-2 h-2 rounded-full bg-slate-100 overflow-hidden"><div className={cn("h-full rounded-full transition-all", cheio ? "bg-rose-500" : pct >= 75 ? "bg-amber-400" : "bg-teal-500")} style={{ width: `${pct}%` }} /></div>
                  </div>
                )
              })
            )}
          </div>
        </aside>
      </div>

      <ExamManagerModal isOpen={isManagerOpen} onOpenChange={setIsManagerOpen} onUpdate={loadProcedures} />

      {montado && sucesso && createPortal(<Sucesso dados={sucesso} onFechar={() => setSucesso(null)} />, document.body)}
    </div>
  )
}

function Sucesso({ dados, onFechar }: { dados: { procs: string[]; dias: Date[]; vagas: number }; onFechar: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Enter" || e.key === "Escape") onFechar() }
    window.addEventListener("keydown", k)
    return () => window.removeEventListener("keydown", k)
  }, [onFechar])
  return (
    <div className="fixed inset-0 z-[400] bg-gradient-to-br from-emerald-600 via-teal-600 to-teal-700 text-white flex flex-col items-center justify-center p-6 animate-in fade-in duration-300" role="dialog" aria-label="Vagas definidas">
      <div className="h-24 w-24 rounded-full bg-white/15 grid place-items-center animate-in zoom-in duration-500"><CheckCircle2 className="h-14 w-14" /></div>
      <h2 className="mt-6 text-3xl md:text-4xl font-bold">Vagas definidas!</h2>
      <p className="mt-2 text-teal-50">A agenda de exames já está atualizada.</p>
      <div className="mt-8 grid grid-cols-3 gap-3 w-full max-w-xl">
        {[{ n: dados.vagas, r: "vagas por exame" }, { n: dados.procs.length, r: dados.procs.length === 1 ? "exame" : "exames" }, { n: dados.dias.length, r: dados.dias.length === 1 ? "dia" : "dias" }].map(c => (
          <div key={c.r} className="rounded-2xl bg-white/12 border border-white/20 py-4 text-center"><p className="text-3xl font-bold tabular-nums">{c.n}</p><p className="text-xs text-teal-50 mt-0.5">{c.r}</p></div>
        ))}
      </div>
      <div className="mt-6 max-w-xl w-full space-y-2 text-sm text-center text-teal-50">
        <p className="uppercase font-semibold tracking-wide">{dados.procs.join(" · ")}</p>
        <p className="font-medium">{dados.dias.map(d => format(d, "dd/MM")).join(" · ")}</p>
      </div>
      <button onClick={onFechar} autoFocus className="mt-10 h-12 px-10 rounded-xl bg-white text-teal-700 font-bold text-sm hover:bg-teal-50">Concluir</button>
    </div>
  )
}
