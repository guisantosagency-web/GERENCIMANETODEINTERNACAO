"use client"
import { useState, useEffect, useMemo, useCallback } from "react"
import { createBrowserClient } from "@supabase/ssr"
import {
  Search, CheckCircle2, Clock, ClipboardCheck, UserCheck, Undo2, Loader2, X,
  ChevronLeft, ChevronRight, RefreshCw, PackageCheck
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { format, parseISO, differenceInCalendarDays } from "date-fns"
import { useAuth } from "@/lib/auth-context"
import { cn } from "@/lib/utils"
import { avisar, confirmar } from "@/lib/feedback"

const POR_PAGINA = 25
type Filtro = "pendentes" | "entregues" | "todos"

export default function ResultadosTab() {
  const [rows, setRows] = useState<any[]>([])
  const [contagem, setContagem] = useState({ total: 0, pendentes: 0, entregues: 0 })
  const [totalFiltrado, setTotalFiltrado] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState("")
  const [termo, setTermo] = useState("")
  const [filter, setFilter] = useState<Filtro>("pendentes")
  const [pagina, setPagina] = useState(0)
  const [recarga, setRecarga] = useState(0)
  const [isUpdating, setIsUpdating] = useState<string | null>(null)

  const { user } = useAuth()
  const supabase = useMemo(() => createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  ), [])

  useEffect(() => { const t = setTimeout(() => setTermo(searchTerm), 400); return () => clearTimeout(t) }, [searchTerm])
  useEffect(() => { setPagina(0) }, [termo, filter])

  // Aplica a busca em uma consulta (nome, CPF ou cartão SUS)
  const comBusca = useCallback((q: any, t: string) => {
    const s = t.trim().replace(/[,()%*\\]/g, " ").replace(/\s+/g, " ")
    if (!s) return q
    const filtros = [`patient_name.ilike.%${s}%`, `cpf.ilike.%${s}%`, `sus.ilike.%${s}%`]
    const dig = s.replace(/\D/g, "")
    if (dig.length >= 3) { const p = dig.split("").join("%"); filtros.push(`cpf.ilike.%${p}%`, `sus.ilike.%${p}%`) }
    return q.or(filtros.join(","))
  }, [])

  // Totais dos três cartões (respeitam a busca) e a página atual (respeita busca e situação)
  useEffect(() => {
    let vivo = true
    const carregar = async () => {
      setIsLoading(true)
      try {
        const base = () => comBusca(supabase.from("exam_appointments").select("id", { count: "exact", head: true }).neq("status", "cancelado").or("cpf.is.null,cpf.not.in.(123.456.789-99,12345678999)"), termo)
        const [tot, ent] = await Promise.all([base(), base().eq("result_delivered", true)])

        let lista = supabase.from("exam_appointments").select("*", { count: "exact" }).neq("status", "cancelado")
        lista = comBusca(lista, termo)
        if (filter === "pendentes") lista = lista.or("result_delivered.is.null,result_delivered.eq.false")
        if (filter === "entregues") lista = lista.eq("result_delivered", true)
        const de = pagina * POR_PAGINA
        const { data, count, error } = await lista
          .order("exam_date", { ascending: false })
          .order("patient_name")
          .range(de, de + POR_PAGINA - 1)
        if (error) throw error
        if (!vivo) return
        if ((data || []).length === 0 && pagina > 0) { setPagina(pagina - 1); return }

        const total = tot.count ?? 0
        const entregues = ent.count ?? 0
        setContagem({ total, entregues, pendentes: Math.max(0, total - entregues) })
        setTotalFiltrado(count ?? 0)
        setRows(data || [])
      } catch (err) {
        console.error(err)
        avisar("Erro ao carregar a lista de exames.")
      } finally {
        if (vivo) setIsLoading(false)
      }
    }
    carregar()
    return () => { vivo = false }
  }, [termo, filter, pagina, recarga, supabase, comBusca])

  const handleDelivery = async (a: any, isDelivered: boolean) => {
    if (!isDelivered && !(await confirmar(`Desfazer a entrega do resultado de ${a.patient_name}?`))) return
    setIsUpdating(a.id)
    try {
      const por = user?.name || "RECEPÇÃO"
      const { error } = await supabase
        .from("exam_appointments")
        .update({
          result_delivered: isDelivered,
          result_delivered_at: isDelivered ? new Date().toISOString() : null,
          result_delivered_by: isDelivered ? por : null
        })
        .eq("id", a.id)

      if (error) {
        if (error.code === "PGRST204" || error.message.includes("column")) {
          avisar("A tabela do banco ainda não tem as colunas de controle de entrega.")
          return
        }
        throw error
      }
      avisar(isDelivered ? "Entrega registrada." : "Entrega desfeita.")
      setRecarga(n => n + 1)
    } catch (err) {
      console.error(err)
      avisar("Erro ao processar a solicitação.")
    } finally {
      setIsUpdating(null)
    }
  }

  const totalPaginas = Math.max(1, Math.ceil(totalFiltrado / POR_PAGINA))
  const abas: { id: Filtro; r: string; n: number; tom: string }[] = [
    { id: "pendentes", r: "Aguardando entrega", n: contagem.pendentes, tom: "bg-orange-500" },
    { id: "entregues", r: "Entregues", n: contagem.entregues, tom: "bg-teal-500" },
    { id: "todos", r: "Todos", n: contagem.total, tom: "bg-slate-500" },
  ]
  const pctEntregue = contagem.total > 0 ? Math.round((contagem.entregues / contagem.total) * 100) : 0

  return (
    <div className="space-y-5 animate-in fade-in duration-500 pb-24">
      {/* RESUMO */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          { r: "Exames", n: contagem.total, d: termo ? "na busca" : "registrados", icon: ClipboardCheck, cor: "bg-blue-50 text-blue-600 border-blue-100" },
          { r: "Aguardando entrega", n: contagem.pendentes, d: "resultado ainda não entregue", icon: Clock, cor: "bg-orange-50 text-orange-600 border-orange-100" },
          { r: "Entregues", n: contagem.entregues, d: `${pctEntregue}% do total`, icon: UserCheck, cor: "bg-teal-50 text-teal-600 border-teal-100" },
        ].map(c => (
          <div key={c.r} className="bg-white rounded-3xl p-5 border border-slate-200/70 shadow-sm flex items-center gap-4">
            <span className={cn("h-12 w-12 rounded-2xl border grid place-items-center shrink-0", c.cor)}><c.icon className="h-6 w-6" /></span>
            <div className="min-w-0">
              <p className="text-3xl font-bold text-slate-800 tabular-nums leading-none">{c.n.toLocaleString("pt-BR")}</p>
              <p className="text-sm font-semibold text-slate-600 mt-1">{c.r}</p>
              <p className="text-xs text-slate-400">{c.d}</p>
            </div>
          </div>
        ))}
      </div>

      {/* BARRA */}
      <div className="bg-white rounded-2xl p-4 md:p-5 shadow-sm border border-slate-100 space-y-4">
        <div className="flex flex-col lg:flex-row gap-3 lg:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="Buscar por nome, CPF ou cartão SUS"
              className="h-12 pl-10 pr-9 !bg-white border-slate-300 rounded-xl text-sm font-semibold text-slate-800 shadow-sm focus-visible:border-teal-500 focus-visible:ring-4 focus-visible:ring-teal-500/15"
            />
            {searchTerm && <button onClick={() => setSearchTerm("")} aria-label="Limpar busca" className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"><X className="h-4 w-4" /></button>}
          </div>
          <Button onClick={() => setRecarga(n => n + 1)} disabled={isLoading} className="h-12 px-5 rounded-xl bg-teal-50 text-teal-700 border border-teal-200 hover:bg-teal-500 hover:text-white font-bold text-xs gap-2 shadow-none">
            <RefreshCw className={cn("h-4 w-4", isLoading && "animate-spin")} /> Atualizar
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          {abas.map(a => {
            const ativo = filter === a.id
            return (
              <button key={a.id} onClick={() => setFilter(a.id)} aria-pressed={ativo}
                className={cn("h-10 pl-4 pr-3 rounded-xl text-xs font-bold border inline-flex items-center gap-2.5 transition-all",
                  ativo ? "bg-slate-800 border-slate-800 text-white shadow-sm" : "bg-white border-slate-200 text-slate-600 hover:border-slate-300")}>
                <span className={cn("h-2 w-2 rounded-full", a.tom)} />{a.r}
                <span className={cn("min-w-6 h-6 px-1.5 rounded-lg grid place-items-center text-[11px] tabular-nums", ativo ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600")}>{a.n.toLocaleString("pt-BR")}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* LISTA */}
      {isLoading && rows.length === 0 ? (
        <div className="py-28 flex flex-col items-center justify-center gap-4">
          <Loader2 className="h-10 w-10 text-teal-500 animate-spin" />
          <p className="text-xs font-semibold text-slate-400">Carregando exames...</p>
        </div>
      ) : rows.length === 0 ? (
        <div className="py-24 bg-white rounded-3xl flex flex-col items-center text-center border border-slate-100 shadow-sm">
          <div className="h-16 w-16 rounded-2xl bg-slate-50 border border-slate-200 grid place-items-center mb-4"><PackageCheck className="h-7 w-7 text-slate-300" /></div>
          <p className="text-sm font-bold text-slate-600">{termo ? "Nenhum exame encontrado" : filter === "pendentes" ? "Nenhum resultado aguardando entrega" : "Nada por aqui"}</p>
          <p className="text-xs text-slate-400 mt-1">{termo ? "Confira a grafia ou busque pelo CPF." : "Quando houver exames, eles aparecem nesta lista."}</p>
        </div>
      ) : (
        <div className={cn("bg-white rounded-3xl overflow-hidden border border-slate-200/70 shadow-sm transition-opacity", isLoading && "opacity-60")}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm min-w-[920px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold uppercase tracking-widest text-slate-500">
                  <th className="py-3.5 pl-6 pr-4">Paciente</th>
                  <th className="py-3.5 px-4">Exame</th>
                  <th className="py-3.5 px-4 w-36">Data do exame</th>
                  <th className="py-3.5 px-4 w-56">Entrega</th>
                  <th className="py-3.5 pl-4 pr-6 w-52 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map(a => {
                  const ok = !!a.result_delivered
                  const dias = a.exam_date ? differenceInCalendarDays(new Date(), parseISO(a.exam_date)) : null
                  const por = !a.result_delivered_by || a.result_delivered_by === "LOGADO" ? "Não registrado" : a.result_delivered_by
                  return (
                    <tr key={a.id} className={cn("hover:bg-teal-50/30 transition-colors", ok && "bg-teal-50/20")}>
                      <td className="py-3.5 pl-6 pr-4">
                        <p className="font-bold text-slate-800 uppercase text-[13px] leading-tight">{a.patient_name}</p>
                        <p className="text-[11px] text-slate-400 font-mono mt-0.5">{a.sus ? `SUS ${a.sus}` : a.cpf ? `CPF ${a.cpf}` : "Sem documento"}</p>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="text-xs font-bold text-slate-700 uppercase">{a.procedure_name}</p>
                        {a.exam_type && <p className="text-[11px] text-slate-400 font-semibold uppercase">{a.exam_type}</p>}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <p className="text-xs font-bold text-slate-700 tabular-nums">{a.exam_date ? format(parseISO(a.exam_date), "dd/MM/yyyy") : "—"}</p>
                        {!ok && dias !== null && dias > 0 && <p className={cn("text-[11px] font-bold", dias >= 15 ? "text-red-600" : dias >= 7 ? "text-amber-600" : "text-slate-400")}>há {dias} {dias === 1 ? "dia" : "dias"}</p>}
                      </td>
                      <td className="py-3.5 px-4">
                        {ok ? (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-teal-50 text-teal-700 border border-teal-200 text-[10px] font-bold"><CheckCircle2 className="h-3 w-3" />Entregue</span>
                            <p className="text-[11px] text-slate-500 font-semibold">{por}{a.result_delivered_at && <> · {format(parseISO(a.result_delivered_at), "dd/MM/yy HH:mm")}</>}</p>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-orange-50 text-orange-700 border border-orange-200 text-[10px] font-bold"><Clock className="h-3 w-3" />Aguardando</span>
                        )}
                      </td>
                      <td className="py-3.5 pl-4 pr-6 text-right">
                        {ok ? (
                          <Button variant="ghost" disabled={isUpdating === a.id} onClick={() => handleDelivery(a, false)}
                            className="h-10 px-4 rounded-xl bg-white text-slate-500 hover:bg-rose-50 hover:text-rose-600 border border-slate-200 hover:border-rose-200 font-bold text-xs gap-2 shadow-none">
                            {isUpdating === a.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Undo2 className="h-4 w-4" />} Desfazer
                          </Button>
                        ) : (
                          <Button disabled={isUpdating === a.id} onClick={() => handleDelivery(a, true)}
                            className="h-10 px-4 rounded-xl bg-teal-500 hover:bg-teal-600 text-white font-bold text-xs gap-2 shadow-sm">
                            {isUpdating === a.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />} Confirmar entrega
                          </Button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div className="bg-slate-50 px-6 py-3 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
            <span className="text-xs text-slate-500 tabular-nums">
              Mostrando <b className="text-slate-800">{(pagina * POR_PAGINA + 1).toLocaleString("pt-BR")}–{Math.min((pagina + 1) * POR_PAGINA, totalFiltrado).toLocaleString("pt-BR")}</b> de <b className="text-slate-800">{totalFiltrado.toLocaleString("pt-BR")}</b>
            </span>
            <div className="flex items-center gap-1.5">
              <button onClick={() => setPagina(n => Math.max(0, n - 1))} disabled={pagina === 0 || isLoading} className="h-9 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1 text-slate-700 hover:bg-white disabled:opacity-40"><ChevronLeft className="h-4 w-4" /> Anterior</button>
              <span className="px-2 text-xs text-slate-500 tabular-nums">Página <b className="text-slate-800">{pagina + 1}</b> de {totalPaginas.toLocaleString("pt-BR")}</span>
              <button onClick={() => setPagina(n => Math.min(totalPaginas - 1, n + 1))} disabled={pagina >= totalPaginas - 1 || isLoading} className="h-9 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1 text-slate-700 hover:bg-white disabled:opacity-40">Próxima <ChevronRight className="h-4 w-4" /></button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
