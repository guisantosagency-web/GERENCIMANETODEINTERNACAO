"use client"
import { useState, useEffect, useMemo } from "react"
import { createBrowserClient } from "@supabase/ssr"
import { Globe, RefreshCw, CheckCircle2, Search, Loader2, UserPlus, Trash2, Undo2, ChevronLeft, ChevronRight, X, ClipboardList, Clock, ListChecks } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { format, addDays, parseISO } from "date-fns"
import { ptBR } from "date-fns/locale"
import { useAuth } from "@/lib/auth-context"
import { upsertMasterPatient } from "@/lib/patient-search"

import { avisar, confirmar } from "@/lib/feedback"
import { cn } from "@/lib/utils"
import { ehPacienteTeste } from "@/lib/paciente-teste"
export default function SisregTab() {
  const [date, setDate] = useState(format(new Date(), 'yyyy-MM-dd'))
  const [imports, setImports] = useState<any[]>([])
  const [searchTerm, setSearchTerm] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [processingId, setProcessingId] = useState<string | null>(null)
  const [situacao, setSituacao] = useState<"todos" | "pendente" | "autorizado">("todos")
  
  const { user } = useAuth()
  const supabase = useMemo(() => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!), [])

  const loadImports = async () => {
    setIsLoading(true)
    try {
      const { data: importData } = await supabase
        .from("exam_sisreg_import")
        .select("*")
        .eq("exam_date", date)
        .order("patient_name")
      
      if (importData) {
        const grouped: Record<string, any> = {}

        importData.forEach(item => {
          // Ignorar consultas e eletrocardiogramas (Filtro solicitado pelo usuário)
          const procUpper = item.procedure_name.toUpperCase()
          if (procUpper.includes("CONSULTA") || procUpper.includes("ELETROCARDIOGRAMA")) return

          if (!grouped[item.cns]) {
            grouped[item.cns] = { ...item, procedures: [item.procedure_name], ids: [item.id] }
          } else {
            grouped[item.cns].procedures.push(item.procedure_name)
            grouped[item.cns].ids.push(item.id)
          }
        })
        setImports(Object.values(grouped))
      }
    } finally {
      setIsLoading(false)
    }
  }

  const handleDirectSchedule = async (patient: any, recarregar = true) => {
    setProcessingId(patient.cns)
    try {
      // 1. Cadastro Mestre Compacto
      await upsertMasterPatient({
        full_name: patient.patient_name.toUpperCase(),
        sus: patient.cns,
        origem_cadastro: 'sisreg_direct'
      })

      // 2. Criar Agendamentos Diretos (Sem vínculo com vaga ou grupo HTO)
      const inserts = patient.procedures.map((sisregProc: string) => ({
        patient_name: patient.patient_name.toUpperCase(),
        sus: patient.cns,
        exam_date: patient.exam_date,
        exam_time: "08:00",
        procedure_name: sisregProc, // Uso direto do nome do SISREG
        exam_type: "SISREG",
        status: 'agendado',
        receptionist_name: user?.name || "SISREG",
        chave_sisreg: ""
      }))

      const { error: apptError } = await supabase.from("exam_appointments").insert(inserts)
      if (apptError) throw new Error(apptError.message)

      // 3. Confirmar na Importação
      await supabase.from("exam_sisreg_import").update({ status: 'confirmed' }).in("id", patient.ids)
      
      if (recarregar) loadImports()
      return true
    } catch (e: any) {
      console.error(e)
      avisar(`Erro: ${e.message}`)
      return false
    } finally {
      setProcessingId(null)
    }
  }

  const handleUnconfirm = async (patient: any) => {
    if (!(await confirmar(`Deseja cancelar o agendamento de ${patient.patient_name}?`))) return
    setIsLoading(true)
    try {
      await supabase.from("exam_appointments").delete().eq("sus", patient.cns).eq("exam_date", patient.exam_date).or(`chave_sisreg.eq.IMPORT_SISREG,chave_sisreg.eq.`)
      await supabase.from("exam_sisreg_import").update({ status: 'pending' }).in("id", patient.ids)
      avisar("Agendamento removido.")
      loadImports()
    } catch (e) {
      console.error(e)
      avisar("Erro ao desfazer.")
    } finally {
      setIsLoading(false)
    }
  }

  const handleDelete = async (item: any) => {
    if (!(await confirmar(`Remover ${item.patient_name} da importação? Ele deixa de aparecer nesta lista.`))) return
    const { error } = await supabase.from("exam_sisreg_import").delete().in("id", item.ids)
    if (error) { avisar("Erro ao remover."); return }
    loadImports()
  }

  const [emLote, setEmLote] = useState(false)
  const autorizarTodos = async (alvos: any[]) => {
    if (alvos.length === 0) return
    if (!(await confirmar(`Autorizar a entrada dos ${alvos.length} pacientes que estão aguardando? Cada um será agendado às 08:00.`))) return
    setEmLote(true)
    let ok = 0
    for (const item of alvos) { if (await handleDirectSchedule(item, false)) ok++ }
    setEmLote(false)
    avisar(ok === alvos.length ? `${ok} pacientes autorizados.` : `${ok} de ${alvos.length} autorizados. Os demais deram erro, tente de novo.`)
    loadImports()
  }
  const irDia = (n: number) => setDate(format(addDays(parseISO(date), n), 'yyyy-MM-dd'))

  useEffect(() => { loadImports() }, [date])

  const filteredImports = useMemo(() => {
    if (!searchTerm) return imports
    const s = searchTerm.toUpperCase()
    return imports.filter(item => 
      item.patient_name.toUpperCase().includes(s) || 
      item.cns.includes(s)
    )
  }, [imports, searchTerm])

  const contagem = {
    todos: filteredImports.length,
    pendente: filteredImports.filter(i => i.status !== 'confirmed').length,
    autorizado: filteredImports.filter(i => i.status === 'confirmed').length,
  }
  const lista = filteredImports.filter(i => situacao === "todos" || (situacao === "autorizado") === (i.status === 'confirmed'))

  const pendentesLista = filteredImports.filter(i => i.status !== 'confirmed')
  const reais = imports.filter(i => !ehPacienteTeste(i.patient_name))
  const pctAut = reais.length > 0 ? Math.round((reais.filter(i => i.status === 'confirmed').length / reais.length) * 100) : 0

  return (
    <div className="space-y-5 animate-in fade-in duration-500 pb-24">
      {/* RESUMO */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { r: "Importados", n: imports.length, d: "pacientes do SISREG no dia", icon: ClipboardList, cor: "bg-blue-50 text-blue-600 border-blue-100" },
          { r: "Aguardando", n: reais.filter(i => i.status !== 'confirmed').length, d: "esperam autorização", icon: Clock, cor: "bg-amber-50 text-amber-600 border-amber-100" },
          { r: "Autorizados", n: reais.filter(i => i.status === 'confirmed').length, d: `${pctAut}% do dia`, icon: CheckCircle2, cor: "bg-emerald-50 text-emerald-600 border-emerald-100" },
        ].map(c => (
          <div key={c.r} className="bg-white rounded-3xl p-5 border border-slate-200/70 shadow-sm flex items-center gap-4">
            <span className={cn("h-12 w-12 rounded-2xl border grid place-items-center shrink-0", c.cor)}><c.icon className="h-6 w-6" /></span>
            <div>
              <p className="text-3xl font-bold text-slate-800 tabular-nums leading-none">{c.n}</p>
              <p className="text-sm font-semibold text-slate-600 mt-1">{c.r}</p>
              <p className="text-xs text-slate-400">{c.d}</p>
            </div>
          </div>
        ))}
      </div>

      {/* BARRA DE CONTROLE */}
      <div className="bg-white rounded-2xl p-4 md:p-5 border border-slate-100 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="flex items-center gap-3 lg:pr-4 lg:border-r lg:border-slate-100 shrink-0">
            <div className="h-11 w-11 rounded-xl bg-teal-50 text-teal-600 border border-teal-100 grid place-items-center"><Globe className="h-5 w-5" /></div>
            <div>
              <h2 className="text-base font-bold text-slate-800 leading-tight">Pacientes SISREG</h2>
              <p className="text-[11px] text-slate-400 font-medium capitalize">{format(parseISO(date), "EEEE, dd 'de' MMMM", { locale: ptBR })}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 flex-1">
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={() => irDia(-1)} aria-label="Dia anterior" className="h-11 w-10 grid place-items-center rounded-xl border border-slate-300 text-slate-600 hover:bg-slate-50"><ChevronLeft className="h-4 w-4" /></button>
              <div className="h-11 bg-white border border-slate-300 rounded-xl px-3 flex flex-col justify-center min-w-[150px]">
                <input type="date" value={date} onChange={e => e.target.value && setDate(e.target.value)} className="bg-transparent border-none outline-none text-xs font-bold text-slate-800 p-0" />
                <span className="text-[10px] text-slate-400 font-semibold capitalize leading-none">{format(parseISO(date), "EEEE", { locale: ptBR })}</span>
              </div>
              <button type="button" onClick={() => irDia(1)} aria-label="Próximo dia" className="h-11 w-10 grid place-items-center rounded-xl border border-slate-300 text-slate-600 hover:bg-slate-50"><ChevronRight className="h-4 w-4" /></button>
              <button type="button" onClick={() => setDate(format(new Date(), 'yyyy-MM-dd'))} className="h-11 px-3 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50">Hoje</button>
            </div>
            <div className="relative flex-1 min-w-[220px]">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Buscar por nome ou cartão SUS..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="h-11 pl-10 pr-9 !bg-white border-slate-300 rounded-xl text-sm font-semibold text-slate-800 shadow-sm focus-visible:border-teal-500 focus-visible:ring-4 focus-visible:ring-teal-500/15"
              />
              {searchTerm && <button type="button" onClick={() => setSearchTerm("")} aria-label="Limpar busca" className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"><X className="h-4 w-4" /></button>}
            </div>
            <Button onClick={loadImports} className="h-11 px-5 rounded-xl bg-teal-500 hover:bg-teal-600 text-white font-bold text-xs gap-2 shadow-sm">
              <RefreshCw className={cn("h-4 w-4", isLoading && "animate-spin")} /> Sincronizar
            </Button>
            {pendentesLista.length > 0 && (
              <Button onClick={() => autorizarTodos(pendentesLista)} disabled={emLote} className="h-11 px-5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs gap-2 shadow-sm">
                {emLote ? <Loader2 className="h-4 w-4 animate-spin" /> : <ListChecks className="h-4 w-4" />} Autorizar todos ({pendentesLista.length})
              </Button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {([
            { v: "todos", r: "Todos" },
            { v: "pendente", r: "Aguardando autorização" },
            { v: "autorizado", r: "Autorizados" },
          ] as const).map(f => {
            const ativo = situacao === f.v
            return (
              <button key={f.v} onClick={() => setSituacao(f.v)} aria-pressed={ativo}
                className={cn("h-9 pl-3.5 pr-2.5 rounded-xl text-xs font-bold border inline-flex items-center gap-2.5 transition-all",
                  ativo ? "bg-slate-800 border-slate-800 text-white shadow-sm" : "bg-white border-slate-200 text-slate-600 hover:border-slate-300")}>
                {f.r}
                <span className={cn("min-w-5 h-5 px-1.5 rounded-lg grid place-items-center text-[10px] tabular-nums", ativo ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600")}>{contagem[f.v]}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* LISTA */}
      {isLoading && imports.length === 0 ? (
        <div className="py-32 flex flex-col items-center justify-center gap-4">
          <Loader2 className="h-10 w-10 text-teal-400 animate-spin" />
          <p className="text-xs font-semibold text-slate-400">Carregando importação do SISREG...</p>
        </div>
      ) : lista.length === 0 ? (
        <div className="py-24 bg-white rounded-3xl border border-slate-100 flex flex-col items-center text-center shadow-sm">
          <div className="h-16 w-16 rounded-2xl bg-slate-50 border border-slate-200 grid place-items-center mb-4"><Globe className="h-7 w-7 text-slate-300" /></div>
          <p className="text-sm font-bold text-slate-600">{imports.length === 0 ? "Nenhum paciente importado nesta data" : "Nenhum paciente neste filtro"}</p>
          <p className="text-xs text-slate-400 mt-1">{imports.length === 0 ? "Escolha outra data ou clique em Sincronizar." : "Mude a situação ou a busca."}</p>
        </div>
      ) : (
        <div className="bg-white rounded-3xl overflow-hidden border border-slate-200/70 shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm min-w-[860px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold uppercase tracking-widest text-slate-500">
                  <th className="py-3.5 pl-6 pr-4">Paciente</th>
                  <th className="py-3.5 px-4 w-52">Cartão SUS</th>
                  <th className="py-3.5 px-4">Procedimentos</th>
                  <th className="py-3.5 px-4 w-40">Situação</th>
                  <th className="py-3.5 pl-4 pr-6 w-56 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lista.map((item, idx) => {
                  const ok = item.status === 'confirmed'
                  return (
                    <tr key={item.cns ?? idx} className="relative hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 pl-6 pr-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <p className="text-[13px] font-bold text-slate-800 uppercase tracking-tight leading-tight">{item.patient_name}</p>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs font-semibold text-slate-600 whitespace-nowrap">{item.cns}</td>
                      <td className="py-3.5 px-4">
                        <p className="text-[11px] font-semibold text-slate-400 mb-1">{item.procedures.length} {item.procedures.length === 1 ? "procedimento" : "procedimentos"}</p>
                        <div className="flex flex-wrap gap-1.5">
                          {item.procedures.map((p: string, pi: number) => (
                            <span key={pi} className="px-2.5 py-1 rounded-lg bg-teal-50/70 border border-teal-100 text-[10px] font-bold uppercase text-teal-800">{p}</span>
                          ))}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className={cn("inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-[11px] font-bold whitespace-nowrap",
                          ok ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-amber-50 text-amber-700 border-amber-200")}>
                          <span className={cn("h-2 w-2 rounded-full", ok ? "bg-emerald-500" : "bg-amber-500")} />
                          {ok ? "Autorizado" : "Aguardando"}
                        </span>
                      </td>
                      <td className="py-3.5 pl-4 pr-6">
                        <div className="flex items-center justify-end gap-2">
                          {ok ? (
                            <Button variant="ghost" onClick={() => handleUnconfirm(item)} className="h-10 px-4 rounded-xl text-slate-500 hover:bg-rose-50 hover:text-rose-600 font-bold text-xs gap-2 border border-slate-200 hover:border-rose-200">
                              <Undo2 className="h-3.5 w-3.5" /> Desfazer
                            </Button>
                          ) : (
                            <>
                              <Button onClick={() => handleDirectSchedule(item)} disabled={processingId === item.cns} className="h-10 px-4 rounded-xl bg-teal-500 hover:bg-teal-600 text-white font-bold text-xs gap-2 shadow-sm">
                                {processingId === item.cns ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
                                Autorizar entrada
                              </Button>
                              <Button variant="ghost" title="Remover da importação" onClick={() => handleDelete(item)} className="h-10 w-10 rounded-xl text-slate-300 hover:bg-rose-50 hover:text-rose-500 border border-transparent hover:border-rose-100">
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
