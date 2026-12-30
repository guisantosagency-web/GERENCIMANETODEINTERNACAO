"use client"
import { CARTAO } from "./blocos"
import { useState, useEffect, useMemo } from "react"
import { createPortal } from "react-dom"
import { createBrowserClient } from "@supabase/ssr"
import {
  Save, Search, Settings2,
  Pencil, Check, X, CheckCircle2, CalendarPlus
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { format, addDays, endOfWeek, eachDayOfInterval, isSameDay, startOfDay } from "date-fns"
import { ptBR } from "date-fns/locale"
import { Calendar } from "@/components/ui/calendar"
import { ExamManagerModal } from "@/components/exam-manager-modal"
import { cn } from "@/lib/utils"
import { FOCO, Secao } from "@/components/central-dashboards/ui"
import { Bloco, CabecalhoPagina, Etapas, Grade, ICONES } from "@/components/pagina"
import { Listagem, BotaoOcupado, useDestaque } from "@/components/listagem"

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

export default function VagasTab() {
  const [date, setDate] = useState<Date>(new Date())                       // dia do monitor
  const [selectedDates, setSelectedDates] = useState<Date[]>([])
  const [slots, setSlots] = useState<any[]>([])
  const [agendados, setAgendados] = useState<Record<string, number>>({})
  const [isLoading, setIsLoading] = useState(false)
  const [erroCarga, setErroCarga] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [dynamicProcedures, setDynamicProcedures] = useState<string[]>(FALLBACK_SLOT_PROCEDURES)
  const [procsSel, setProcsSel] = useState<string[]>([])
  const [filtroProc, setFiltroProc] = useState("")
  const [newTotalSlots, setNewTotalSlots] = useState("")
  const [editando, setEditando] = useState(false)
  const [sucesso, setSucesso] = useState<null | { procs: string[]; dias: Date[]; vagas: number }>(null)
  const [isManagerOpen, setIsManagerOpen] = useState(false)
  const [montado, setMontado] = useState(false)
  const [tentou, setTentou] = useState(false)
  const [removendo, setRemovendo] = useState<string | null>(null)
  const [destaque, destacar] = useDestaque()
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
    setErroCarga(false)
    try {
      const dateStr = format(date, "yyyy-MM-dd")
      const [{ data: sl, error }, { data: ap, error: erroAg }] = await Promise.all([
        supabase.from("exam_slots").select("*").eq("exam_date", dateStr),
        supabase.from("exam_appointments").select("procedure_name").eq("exam_date", dateStr).neq("status", "cancelado").eq("is_encaixe", false).or("exam_type.is.null,exam_type.neq.SISREG"),
      ])
      if (sl && !error) setSlots(sl)
      if (error || erroAg) setErroCarga(true)
      const cont: Record<string, number> = {}
      ap?.forEach((a: any) => { cont[a.procedure_name] = (cont[a.procedure_name] || 0) + 1 })
      setAgendados(cont)
    } catch (e) {
      console.error(e)
      setErroCarga(true)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => { loadProcedures() }, [])
  useEffect(() => { setSlots([]); setAgendados({}); loadSlots() }, [date])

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

  const limpar = () => { setProcsSel([]); setSelectedDates([]); setNewTotalSlots(""); setEditando(false); setFiltroProc(""); setTentou(false) }

  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault()
    setTentou(true)
    if (!podeSalvar) return
    setIsSaving(true)
    try {
      const inserts = procsSel.flatMap(p =>
        selectedDates.map(d => ({ exam_date: format(d, "yyyy-MM-dd"), procedure_name: p, total_slots: qtd }))
      )

      // Antes de salvar, mostra o que vai ser substituído e o que fica abaixo do já agendado
      const datas = inserts.map(i => i.exam_date)
      const [{ data: atuais, error: erroAtuais }, { data: jaAgendados, error: erroAg }] = await Promise.all([
        supabase.from("exam_slots").select("exam_date, procedure_name, total_slots").in("procedure_name", procsSel).in("exam_date", datas),
        supabase.from("exam_appointments").select("exam_date, procedure_name")
          .in("procedure_name", procsSel).in("exam_date", datas).neq("status", "cancelado").eq("is_encaixe", false).or("exam_type.is.null,exam_type.neq.SISREG"),
      ])
      if (erroAtuais || erroAg) throw erroAtuais || erroAg
      const dia = (d: string) => format(new Date(d + "T00:00:00"), "dd/MM")
      const ocup: Record<string, number> = {}
      jaAgendados?.forEach((a: any) => { const k = `${a.procedure_name}|${a.exam_date}`; ocup[k] = (ocup[k] || 0) + 1 })
      const mudam = (atuais || []).filter((x: any) => x.total_slots !== qtd)
      const acima = inserts.filter(i => (ocup[`${i.procedure_name}|${i.exam_date}`] || 0) > i.total_slots)
      const avisos: string[] = []
      if (mudam.length > 0) avisos.push(`${mudam.length} vaga(s) já definida(s) serão substituídas: ${mudam.slice(0, 4).map((x: any) => `${x.procedure_name} ${dia(x.exam_date)} de ${x.total_slots} para ${qtd}`).join("; ")}${mudam.length > 4 ? "; e outras" : ""}.`)
      if (acima.length > 0) avisos.push(`${acima.length} ficam abaixo do que já está agendado: ${acima.slice(0, 3).map(i => `${i.procedure_name} ${dia(i.exam_date)} (${ocup[`${i.procedure_name}|${i.exam_date}`]} agendados)`).join("; ")}. Os agendamentos continuam, mas não entra ninguém novo.`)
      if (avisos.length > 0 && !(await confirmar(`${avisos.join(" ")} Salvar mesmo assim?`))) { setIsSaving(false); return }
      const { error } = await supabase.from("exam_slots").upsert(inserts, { onConflict: "exam_date,procedure_name" })
      if (error) throw error
      setSucesso({ procs: [...procsSel], dias: [...selectedDates], vagas: qtd })
      destacar(procsSel[0])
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
      ? `${s.procedure_name} já tem ${ocupadas} agendamento(s) neste dia. Eles continuam marcados, mas não entra ninguém novo. Fechar as vagas do dia?`
      : `Fechar as vagas de ${s.procedure_name} neste dia? Não será possível agendar até definir vagas de novo.`
    if (!(await confirmar(msg))) return
    setRemovendo(s.id)
    try {
      const { error } = await supabase.from("exam_slots").delete().eq("id", s.id)
      if (error) throw error
      avisar("Vagas do dia fechadas.", "sucesso")
      await loadSlots()
    } catch (e) {
      console.error(e)
      avisar("Erro ao fechar as vagas do dia.", "erro")
    } finally {
      setRemovendo(null)
    }
  }

  const atalhos = [
    { r: "Hoje", f: () => addDias([new Date()]) },
    { r: "Amanhã", f: () => addDias([addDays(new Date(), 1)]) },
    { r: "Dias úteis da semana", f: () => addDias(eachDayOfInterval({ start: new Date(), end: endOfWeek(new Date(), { weekStartsOn: 1 }) }).filter(d => d.getDay() !== 0 && d.getDay() !== 6)) },
  ]

  const etapaAtual = selectedDates.length === 0 ? 0 : procsSel.length === 0 ? 1 : newTotalSlots === "" ? 2 : 3

  return (
    <div className="space-y-4 animate-in fade-in duration-150 pb-16">
      <CabecalhoPagina
        icon={ICONES.vagas}
        titulo="Vagas de exames"
        meio={
          <Etapas
            className="p-2 max-w-2xl xl:mx-auto"
            atual={etapaAtual}
            itens={[
              { rotulo: "Dias", icon: ICONES.data },
              { rotulo: "Exames", icon: ICONES.exames },
              { rotulo: "Vagas", icon: ICONES.vagas },
              { rotulo: "Aplicar", icon: ICONES.confirmar },
            ]}
          />
        }
        acoes={
          <Button type="button" variant="outline" onClick={() => setIsManagerOpen(true)} className="h-9 gap-2">
            <Settings2 className="h-4 w-4" /> Editar procedimentos
          </Button>
        }
      />

      <form onSubmit={handleSave} className="space-y-4">
          {editando && (
            <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-sm font-semibold">
              <span className="flex items-center gap-2"><Pencil aria-hidden className="h-4 w-4" /> Editando vagas existentes</span>
              <button type="button" onClick={limpar} className={cn("rounded underline underline-offset-2", FOCO)}>Cancelar edição</button>
            </div>
          )}

        <Grade className="items-stretch">
          <Bloco largura={4} className="md:col-span-5 xl:col-span-4 flex flex-col">
            <Secao icon={ICONES.data} titulo="Dias" detalhe="Clique nos dias do calendário ou use os atalhos" className={cn("flex-1 flex flex-col", editando && "border-amber-500")}>
            <div className="flex-1 flex flex-col gap-3">
              <div className="rounded-2xl border w-full overflow-hidden">
                <Calendar mode="multiple" disabled={{ before: startOfDay(new Date()) }} selected={selectedDates} onSelect={(d) => setSelectedDates([...(d || [])].sort((a, b) => a.getTime() - b.getTime()))} locale={ptBR}
                  className="w-full p-2 [&_td]:aspect-auto [&_td]:h-10 [&_td_button]:aspect-auto [&_td_button]:h-full"
                  classNames={{ root: "w-full" }} />
              </div>
              <div className="flex-1 flex flex-col gap-2 min-w-0">
                <div className="flex flex-wrap gap-2">
                  {atalhos.map(a => <Button type="button" variant="outline" size="sm" key={a.r} onClick={a.f} className="gap-1.5"><CalendarPlus className="h-3.5 w-3.5" />{a.r}</Button>)}
                  {selectedDates.length > 0 && <Button type="button" variant="ghost" size="sm" onClick={() => setSelectedDates([])}>Limpar dias</Button>}
                </div>
                <div className="flex-1 flex flex-wrap gap-2 p-3 rounded-lg border border-dashed min-h-[64px] content-start">
                  {selectedDates.length === 0 && <p className="text-sm text-muted-foreground m-auto">Nenhum dia selecionado</p>}
                  {selectedDates.map(d => (
                    <span key={d.toISOString()} className="bg-muted text-foreground pl-2.5 pr-1 py-1 rounded-md text-sm inline-flex items-center gap-1.5 tabular-nums">
                      <span><b className="font-semibold">{format(d, "dd/MM")}</b> <span className="text-muted-foreground capitalize">{format(d, "EEE", { locale: ptBR })}</span></span>
                      <button type="button" aria-label={`Remover dia ${format(d, "dd/MM")}`} onClick={() => setSelectedDates(a => a.filter(x => !isSameDay(x, d)))} className={cn("h-6 w-6 grid place-items-center rounded text-muted-foreground hover:text-destructive", FOCO)}><X aria-hidden className="h-3.5 w-3.5" /></button>
                    </span>
                  ))}
                </div>
                {tentou && selectedDates.length === 0 && <p role="alert" className="text-sm font-medium text-destructive">Selecione ao menos um dia.</p>}
              </div>
            </div>
            </Secao>
          </Bloco>

          <Bloco largura={5} className="md:col-span-7 xl:col-span-5 flex flex-col">
            <Secao icon={ICONES.exames} titulo="Exames" detalhe="Escolha um ou mais procedimentos" className={cn("flex-1 flex flex-col", editando && "border-amber-500")}>
              <div className="flex-1 flex flex-col gap-3">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input aria-label="Filtrar procedimentos" value={filtroProc} onChange={e => setFiltroProc(e.target.value)} placeholder="Filtrar procedimentos"
                  className="h-10 pl-10 bg-card rounded-lg text-sm" />
              </div>
              <Button type="button" variant="outline" onClick={alternarTodos} className="h-10">
                {procsSel.length === dynamicProcedures.length ? "Limpar seleção" : "Selecionar todos"}
              </Button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 content-start">
              {procsVisiveis.length === 0 && <p className="text-sm text-muted-foreground py-2 col-span-full">Nenhum procedimento encontrado.</p>}
              {procsVisiveis.map(p => {
                const on = procsSel.includes(p)
                return (
                  <button type="button" key={p} onClick={() => alternarProc(p)} aria-pressed={on}
                    className={cn("min-h-12 min-w-0 break-words py-2 px-3 rounded-2xl border text-sm inline-flex items-center gap-2 text-left transition-colors duration-150", FOCO,
                      on ? "bg-brand-soft border-primary text-brand-strong font-semibold" : "bg-card border-input text-secondary-foreground hover:bg-muted")}>
                    <span aria-hidden className={cn("h-4 w-4 shrink-0 rounded grid place-items-center border", on ? "bg-primary border-primary text-primary-foreground" : "border-input")}>{on && <Check className="h-3 w-3" />}</span>
                    {p}
                  </button>
                )
              })}
            </div>
              {tentou && procsSel.length === 0 && <p role="alert" className="text-sm font-medium text-destructive">Selecione ao menos um exame.</p>}
              </div>
            </Secao>
          </Bloco>

          <Bloco largura={3} className="sm:col-span-12 xl:col-span-3 flex flex-col">
            <Secao icon={ICONES.vagas} titulo="Vagas por exame, por dia" detalhe="O mesmo número vale para cada exame e cada dia escolhido" className={cn("flex flex-col", editando && "border-amber-500")}>
            <input
              aria-label="Vagas por exame, por dia"
              aria-invalid={tentou && newTotalSlots === ""}
              aria-describedby={tentou && newTotalSlots === "" ? "erro-vagas" : undefined}
              type="number" min={0} inputMode="numeric" value={newTotalSlots} onChange={e => setNewTotalSlots(e.target.value)} placeholder="0"
              className={cn("w-full h-32 rounded-3xl border border-input bg-card text-center text-6xl font-semibold tabular-nums text-foreground [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none", FOCO)}
            />
            {tentou && newTotalSlots === "" && <p id="erro-vagas" role="alert" className="mt-2 text-sm font-medium text-destructive">Informe a quantidade de vagas (pode ser 0).</p>}
            </Secao>

          {/* Resumo + salvar */}
          <div className="flex-1 rounded-3xl bg-brand-strong text-white p-5 flex flex-col justify-center gap-4">
            <p className="text-sm text-white/90">
              {totalRegistros > 0 && newTotalSlots !== ""
                ? <><b>{qtd}</b> {qtd === 1 ? "vaga" : "vagas"} × <b>{procsSel.length}</b> {procsSel.length === 1 ? "exame" : "exames"} × <b>{selectedDates.length}</b> {selectedDates.length === 1 ? "dia" : "dias"} <span>= {totalRegistros} {totalRegistros === 1 ? "registro" : "registros"}</span></>
                : <span>Escolha exames, dias e a quantidade de vagas.</span>}
            </p>
            <BotaoOcupado type="submit" ocupado={isSaving} className="h-12 w-full bg-white text-primary hover:bg-white/90 gap-2">
              <Save className="h-4 w-4" /> {editando ? "Salvar alterações" : "Aplicar vagas"}
            </BotaoOcupado>
          </div>
          </Bloco>
        </Grade>
      </form>

      {/* MONITOR DO DIA: números do dia ao lado da lista */}
      <Grade className="items-stretch">
        <Bloco largura={4} className="md:col-span-12 flex flex-col">
          <dl className={cn(CARTAO, "flex-1 p-3 grid grid-cols-3 xl:grid-cols-1 xl:auto-rows-fr gap-3")}>
            {(() => {
              const total = slots.reduce((n: number, s: any) => n + s.total_slots, 0)
              const ocupadas = slots.reduce((n: number, s: any) => n + (agendados[s.procedure_name] || 0), 0)
              const livres = slots.reduce((n: number, s: any) => n + Math.max(0, s.total_slots - (agendados[s.procedure_name] || 0)), 0)
              return [{ r: "Livres no dia", v: livres }, { r: "Ocupadas", v: ocupadas }, { r: "Vagas totais", v: total }].map((x, i) => (
                <div key={x.r} className={cn("min-w-0 rounded-2xl p-4 flex flex-col-reverse justify-center gap-1", i === 0 ? "bg-primary text-primary-foreground" : "bg-muted/60")}>
                  <dt className="text-xs font-medium">{x.r}</dt>
                  <dd className="text-3xl font-semibold tabular-nums leading-none">{isLoading ? "..." : x.v}</dd>
                </div>
              ))
            })()}
          </dl>
        </Bloco>
        <Bloco largura={8} className="flex flex-col">
      <Secao
        className="flex-1"
        icon={ICONES.agenda}
        titulo="Vagas do dia"
        detalhe={format(date, "EEEE, dd 'de' MMMM", { locale: ptBR })}
        acao={
          <Input aria-label="Data do monitor" type="date" value={format(date, "yyyy-MM-dd")} onChange={e => e.target.value && setDate(new Date(e.target.value + "T00:00:00"))}
            className="h-10 w-full sm:w-44 bg-card rounded-full text-sm" />
        }
      >
        <Listagem<any>
          rotulo="Vagas do dia"
          tituloNome="Procedimento"
          ordenarPorNome
          itens={slots}
          chave={s => s.procedure_name}
          nome={s => s.procedure_name}
          colunas={[
            { id: "ocupacao", titulo: "Ocupação", valor: s => agendados[s.procedure_name] || 0, celula: s => {
              const ocup = agendados[s.procedure_name] || 0
              const pct = s.total_slots > 0 ? Math.min(100, Math.round((ocup / s.total_slots) * 100)) : 0
              return (
                <>
                  <span><b className="font-semibold">{ocup}</b> de <b className="font-semibold">{s.total_slots}</b> ocupadas</span>
                  <span aria-hidden className="mt-1 block h-1.5 w-full max-w-40 rounded-full bg-muted overflow-hidden"><span className={cn("block h-full rounded-full", s.total_slots > 0 && ocup >= s.total_slots ? "bg-destructive" : pct >= 75 ? "bg-amber-500" : "bg-chart")} style={{ width: `${pct}%` }} /></span>
                </>
              )
            } },
            { id: "livres", titulo: "Livres", valor: s => Math.max(0, s.total_slots - (agendados[s.procedure_name] || 0)), celula: s => Math.max(0, s.total_slots - (agendados[s.procedure_name] || 0)) },
          ]}
          status={s => {
            const ocup = agendados[s.procedure_name] || 0
            if (s.total_slots > 0 && ocup >= s.total_slots) return { rotulo: "Esgotado", tom: "perigo" }
            if (s.total_slots === 0) return { rotulo: "Sem vagas", tom: "neutro" }
            return ocup / s.total_slots >= 0.75 ? { rotulo: "Quase cheio", tom: "atencao" } : { rotulo: "Disponível", tom: "sucesso" }
          }}
          acoes={s => [
            { rotulo: "Editar vagas", icon: ICONES.editar, onClick: () => editar(s), desabilitado: !!removendo },
            { rotulo: "Fechar vagas do dia", icon: ICONES.excluir, perigo: true, onClick: () => handleDelete(s), ocupado: removendo === s.id, desabilitado: !!removendo },
          ]}
          destaque={destaque}
          carregando={isLoading}
          erro={erroCarga}
          onTentarNovamente={loadSlots}
          alturaMaxima={null}
          vazio={{ icon: ICONES.exames, titulo: "Nenhuma vaga definida", dica: "Sem vagas definidas, não é possível agendar exames neste dia." }}
        />
      </Secao>
        </Bloco>
      </Grade>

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
    <div className="fixed inset-0 z-[400] bg-black/50 flex items-center justify-center p-4 animate-in fade-in duration-150" role="dialog" aria-modal="true" aria-label="Vagas definidas">
      <div className="w-full max-w-md max-h-full overflow-y-auto bg-card rounded-xl border shadow-md p-5 text-center">
        <CheckCircle2 aria-hidden className="mx-auto h-10 w-10 text-emerald-700" />
        <h2 className="mt-3 text-2xl font-semibold text-foreground">Vagas definidas!</h2>
        <p className="mt-1 text-sm text-muted-foreground">A agenda de exames já está atualizada.</p>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {[{ n: dados.vagas, r: "vagas por exame" }, { n: dados.procs.length, r: dados.procs.length === 1 ? "exame" : "exames" }, { n: dados.dias.length, r: dados.dias.length === 1 ? "dia" : "dias" }].map(c => (
            <div key={c.r} className="rounded-lg border py-3"><p className="text-2xl font-semibold tabular-nums text-foreground">{c.n}</p><p className="text-xs text-muted-foreground mt-0.5">{c.r}</p></div>
          ))}
        </div>
        <div className="mt-4 space-y-1 text-sm">
          <p className="font-semibold text-foreground">{dados.procs.join(" · ")}</p>
          <p className="text-muted-foreground tabular-nums">{dados.dias.map(d => format(d, "dd/MM")).join(" · ")}</p>
        </div>
        <Button onClick={onFechar} autoFocus className="mt-5 h-10 px-8">Concluir</Button>
      </div>
    </div>
  )
}
