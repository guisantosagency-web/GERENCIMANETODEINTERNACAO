"use client"
import { FaixaStatus, Cartao, BuscaPilula, BOTAO_REDONDO, CARTAO, LISTA_NO_CARTAO } from "./blocos"
import { useState, useEffect, useMemo, useCallback } from "react"
import { createBrowserClient } from "@supabase/ssr"
import {
  Search, CheckCircle2, Clock, ClipboardCheck, Undo2, X, RefreshCw
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { format, parseISO, differenceInCalendarDays } from "date-fns"
import { useAuth } from "@/lib/auth-context"
import { cn } from "@/lib/utils"
import { Kpi, FOCO } from "@/components/central-dashboards/ui"
import { Grade, Bloco, BarraFerramentas, ICONES } from "@/components/pagina"
import { Listagem, BotaoOcupado, useDestaque } from "@/components/listagem"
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

  const [erroCarga, setErroCarga] = useState(false)
  const [destaque, destacar] = useDestaque()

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

  // Exame marcado para depois de hoje ainda não tem resultado para entregar
  const hoje = format(new Date(), "yyyy-MM-dd")
  const semTeste = "cpf.is.null,cpf.not.in.(123.456.789-99,12345678999)"
  const naoEntregue = "result_delivered.is.null,result_delivered.eq.false"

  // Totais dos três cartões (respeitam a busca) e a página atual (respeita busca e situação)
  useEffect(() => {
    let vivo = true
    const carregar = async () => {
      setIsLoading(true)
      setErroCarga(false)
      try {
        const base = () => comBusca(supabase.from("exam_appointments").select("id", { count: "exact", head: true }).neq("status", "cancelado").or(semTeste), termo)
        const [tot, ent, pen] = await Promise.all([base(), base().eq("result_delivered", true), base().or(naoEntregue).lte("exam_date", hoje)])

        let lista = supabase.from("exam_appointments").select("*", { count: "exact" }).neq("status", "cancelado").or(semTeste)
        lista = comBusca(lista, termo)
        if (filter === "pendentes") lista = lista.or(naoEntregue).lte("exam_date", hoje)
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
        setContagem({ total, entregues, pendentes: pen.count ?? 0 })
        setTotalFiltrado(count ?? 0)
        setRows(data || [])
      } catch (err) {
        console.error(err)
        if (vivo) setErroCarga(true)
        avisar("Erro ao carregar a lista de exames.")
      } finally {
        if (vivo) setIsLoading(false)
      }
    }
    carregar()
    return () => { vivo = false }
  }, [termo, filter, pagina, recarga, supabase, comBusca, hoje])

  const handleDelivery = async (a: any, isDelivered: boolean) => {
    if (isUpdating) return
    if (!isDelivered && !(await confirmar(`Desfazer a entrega do resultado de ${a.patient_name}?`))) return
    setIsUpdating(a.id)
    try {
      const por = user?.name || "RECEPÇÃO"
      let gravar = supabase
        .from("exam_appointments")
        .update({
          result_delivered: isDelivered,
          result_delivered_at: isDelivered ? new Date().toISOString() : null,
          result_delivered_by: isDelivered ? por : null
        })
        .eq("id", a.id)
      // Outra pessoa pode ter registrado a entrega enquanto a lista estava aberta
      if (isDelivered) gravar = gravar.or(naoEntregue)
      const { data: gravados, error } = await gravar.select("id")

      if (error) {
        if (error.code === "PGRST204" || error.message.includes("column")) {
          avisar("A tabela do banco ainda não tem as colunas de controle de entrega.")
          return
        }
        throw error
      }
      if (!gravados?.length) {
        avisar(isDelivered ? "Essa entrega já tinha sido registrada. A lista foi atualizada." : "Não foi possível desfazer. A lista foi atualizada.", "aviso")
        setRecarga(n => n + 1)
        return
      }
      avisar(isDelivered ? "Entrega registrada." : "Entrega desfeita.")
      destacar(a.id)
      setRecarga(n => n + 1)
    } catch (err) {
      console.error(err)
      avisar("Erro ao processar a solicitação.")
    } finally {
      setIsUpdating(null)
    }
  }

  const abas: { id: Filtro; r: string; n: number; icone: any }[] = [
    { id: "pendentes", r: "Aguardando entrega", n: contagem.pendentes, icone: Clock },
    { id: "entregues", r: "Entregues", n: contagem.entregues, icone: CheckCircle2 },
    { id: "todos", r: "Todos", n: contagem.total, icone: ClipboardCheck },
  ]
  const realizados = contagem.entregues + contagem.pendentes
  const pctEntregue = realizados > 0 ? Math.round((contagem.entregues / realizados) * 100) : 0
  const futuro = (a: any) => !a.result_delivered && !!a.exam_date && a.exam_date > hoje

  const diasDe = (a: any) => a.exam_date ? differenceInCalendarDays(new Date(), parseISO(a.exam_date)) : null
  const porDe = (a: any) => !a.result_delivered_by || a.result_delivered_by === "LOGADO" ? "Não registrado" : a.result_delivered_by

  return (
    <div className="space-y-4 pb-12">
      {/* FAIXA DE STATUS + PROGRESSO */}
      <Grade className="items-stretch">
        <FaixaStatus titulo="Situação das entregas" className="col-span-12 xl:col-span-9"
          itens={abas.map(a => ({
            rotulo: a.r, valor: a.n.toLocaleString("pt-BR"), icon: a.icone,
            detalhe: a.id === "todos" && termo ? "na busca" : undefined,
            onClick: () => setFilter(a.id), ativo: filter === a.id,
          }))} />
        <div className={cn(CARTAO, "col-span-12 xl:col-span-3 p-5 flex flex-col justify-between gap-4")}>
          <p className="text-sm font-medium text-muted-foreground">Já entregues</p>
          <p className="text-5xl font-semibold tabular-nums leading-none">{pctEntregue}<span className="text-primary">%</span></p>
          <div aria-hidden className="h-3 rounded-full bg-muted overflow-hidden"><div className="h-full rounded-full bg-primary" style={{ width: `${pctEntregue}%` }} /></div>
        </div>
      </Grade>

      <Cartao icon={ICONES.entrega} titulo="Resultados"
        acoes={<>
          <BuscaPilula rotulo="Buscar exame" valor={searchTerm} onChange={setSearchTerm} placeholder="Nome, CPF ou cartão SUS" className="sm:max-w-sm" />
          <button type="button" onClick={() => setRecarga(n => n + 1)} disabled={isLoading} aria-label="Atualizar" title="Atualizar" className={BOTAO_REDONDO}>
            <RefreshCw aria-hidden className={cn("h-4 w-4", isLoading && "animate-spin")} />
          </button>
        </>}>
      <Listagem<any>
        className={LISTA_NO_CARTAO}
        rotulo="Entrega de resultados"
        itens={rows}
        chave={a => a.id}
        nome={a => a.patient_name}
        meta={a => a.sus ? `SUS ${a.sus}` : a.cpf ? `CPF ${a.cpf}` : "Sem documento"}
        colunas={[
          { id: "exame", titulo: "Exame", celula: a => <><span className="font-medium">{a.procedure_name}</span>{a.exam_type && <span className="block text-xs text-muted-foreground">{a.exam_type}</span>}</> },
          { id: "data", titulo: "Data do exame", celula: a => a.exam_date ? format(parseISO(a.exam_date), "dd/MM/yyyy") : "—" },
          { id: "espera", titulo: "Espera", celula: a => {
            const dias = diasDe(a)
            if (a.result_delivered) return <span className="text-muted-foreground">Encerrada</span>
            if (futuro(a)) return <span className="text-muted-foreground">-</span>
            if (dias === null || dias <= 0) return "Hoje"
            return <span className={cn("font-semibold", dias >= 15 ? "text-destructive" : dias >= 7 ? "text-amber-800" : "text-foreground")}>{dias} {dias === 1 ? "dia" : "dias"}</span>
          } },
          { id: "entrega", titulo: "Entregue por", prioridade: 2, celula: a => a.result_delivered
            ? <>{porDe(a)}{a.result_delivered_at && <span className="block text-xs text-muted-foreground">{format(parseISO(a.result_delivered_at), "dd/MM/yy HH:mm")}</span>}</>
            : <span className="text-muted-foreground">-</span> },
        ]}
        status={a => a.result_delivered ? { rotulo: "Entregue", tom: "sucesso" } : futuro(a) ? { rotulo: "Agendado", tom: "neutro" } : { rotulo: "Aguardando", tom: "atencao" }}
        acoesExtras={a => futuro(a) ? null : (
          <BotaoOcupado variant="outline" size="sm" ocupado={isUpdating === a.id} textoOcupado={a.result_delivered ? "Desfazendo..." : "Confirmando..."}
            disabled={!!isUpdating} onClick={() => handleDelivery(a, !a.result_delivered)} className="h-11 rounded-lg border-input @2xl:h-9"
            aria-label={`${a.result_delivered ? "Desfazer entrega" : "Confirmar entrega"}: ${a.patient_name}`}>
            {a.result_delivered ? <><Undo2 aria-hidden /> Desfazer</> : <><CheckCircle2 aria-hidden /> Confirmar entrega</>}
          </BotaoOcupado>
        )}
        destaque={destaque}
        paginacao={{ pagina: pagina + 1, porPagina: POR_PAGINA, total: totalFiltrado, onPagina: p => setPagina(p - 1) }}
        carregando={isLoading}
        erro={erroCarga}
        onTentarNovamente={() => setRecarga(n => n + 1)}
        vazio={{
          icon: ICONES.entrega,
          titulo: termo ? "Nenhum exame encontrado" : filter === "pendentes" ? "Nenhum resultado aguardando entrega" : "Nada por aqui",
          dica: termo ? "Confira a grafia ou busque pelo CPF." : "Quando houver exames, eles aparecem nesta lista.",
          filtros: termo ? [`Busca: ${termo}`] : [],
          acao: termo ? { rotulo: "Limpar busca", onClick: () => setSearchTerm("") } : undefined,
        }}
      />
      </Cartao>
    </div>
  )
}
