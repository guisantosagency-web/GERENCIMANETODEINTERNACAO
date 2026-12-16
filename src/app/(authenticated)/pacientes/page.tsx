"use client"

import { useState, useMemo, useEffect, useCallback } from "react"
import { createBrowserClient } from "@supabase/ssr"
import {
  Search, User, Phone, MapPin, FileText, Activity, Stethoscope, Syringe, FlaskConical,
  ChevronRight, ChevronLeft, X, Loader2, Heart, UserCircle2, ArrowLeft, History, Mail, IdCard,
  Clock, Copy, Users, CalendarClock, Pencil, Save
} from "lucide-react"
import { format, parseISO, isValid, intervalToDuration, formatDistanceToNow } from "date-fns"
import { ptBR } from "date-fns/locale"
import { type MasterPatient } from "@/lib/patient-search"
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet"
import { avisar } from "@/lib/feedback"
import { cn } from "@/lib/utils"

type Tipo = "internacao" | "exame" | "triagem" | "consulta"

interface Evento {
  id: string
  tipo: Tipo
  iso: string
  hora: string
  titulo: string
  detalhe?: string
  status?: string
  statusCor?: string
  extras: string[]
}

const TIPOS: Record<Tipo, { r: string; plural: string; icon: any; tile: string; ponto: string; pill: string }> = {
  internacao: { r: "Internação", plural: "Internações", icon: Stethoscope, tile: "from-indigo-500 to-indigo-600", ponto: "bg-indigo-500", pill: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  exame: { r: "Exame", plural: "Exames", icon: FlaskConical, tile: "from-amber-500 to-orange-500", ponto: "bg-amber-500", pill: "bg-amber-50 text-amber-700 border-amber-200" },
  triagem: { r: "Triagem", plural: "Triagens", icon: Syringe, tile: "from-purple-500 to-fuchsia-600", ponto: "bg-purple-500", pill: "bg-purple-50 text-purple-700 border-purple-200" },
  consulta: { r: "Consulta", plural: "Consultas", icon: Activity, tile: "from-emerald-500 to-teal-600", ponto: "bg-emerald-500", pill: "bg-emerald-50 text-emerald-700 border-emerald-200" },
}

const ORIGENS: Record<string, { r: string; pill: string }> = {
  internacao: { r: "Internação", pill: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  exames: { r: "Exames", pill: "bg-amber-50 text-amber-700 border-amber-200" },
  triagem: { r: "Triagem", pill: "bg-purple-50 text-purple-700 border-purple-200" },
  consulta: { r: "Consulta", pill: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  reception_arrival: { r: "Recepção", pill: "bg-teal-50 text-teal-700 border-teal-200" },
  sisreg_direct: { r: "SISREG", pill: "bg-sky-50 text-sky-700 border-sky-200" },
  manual: { r: "Manual", pill: "bg-slate-100 text-slate-600 border-slate-200" },
}
const origemDe = (k?: string | null) => ORIGENS[k || ""] || ORIGENS.manual

const STATUS_EXAME: Record<string, { r: string; cor: string }> = {
  agendado: { r: "Agendado", cor: "bg-blue-50 text-blue-700 border-blue-200" },
  presente: { r: "Presente", cor: "bg-orange-50 text-orange-700 border-orange-200" },
  realizando: { r: "Realizando", cor: "bg-sky-50 text-sky-700 border-sky-200" },
  finalizado: { r: "Finalizado", cor: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  falta: { r: "Falta", cor: "bg-rose-50 text-rose-700 border-rose-200" },
  cancelado: { r: "Cancelado", cor: "bg-slate-100 text-slate-500 border-slate-200" },
}

function paraISO(v?: string | null): string {
  if (!v) return ""
  const s = String(v).trim()
  const br = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/)
  if (br) return `${br[3]}-${br[2]}-${br[1]}`
  const iso = s.match(/^(\d{4}-\d{2}-\d{2})/)
  return iso ? iso[1] : ""
}
const bonito = (iso: string) => { const d = iso ? parseISO(iso) : null; return d && isValid(d) ? format(d, "dd/MM/yyyy") : "Sem data" }

function idadeExtenso(iso?: string | null) {
  const s = paraISO(iso)
  if (!s) return null
  const d = parseISO(s)
  if (!isValid(d) || d > new Date()) return null
  const { years = 0, months = 0 } = intervalToDuration({ start: d, end: new Date() })
  if (years === 0) return `${months} ${months === 1 ? "mês" : "meses"}`
  return `${years} ${years === 1 ? "ano" : "anos"}`
}

const POR_PAGINA = 25

const dig = (v: string) => v.replace(/\D/g, "")
const maskCPF = (v: string) => { const d = dig(v).slice(0, 11); return d.replace(/^(\d{3})(\d)/, "$1.$2").replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3").replace(/\.(\d{3})(\d)/, ".$1-$2") }
const maskCNS = (v: string) => { const d = dig(v).slice(0, 15); return [d.slice(0, 3), d.slice(3, 7), d.slice(7, 11), d.slice(11, 15)].filter(Boolean).join(" ") }
const maskTel = (v: string) => { const d = dig(v).slice(0, 11); if (d.length <= 2) return d; if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`; if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`; return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` }
const MASCARAS: Record<string, (v: string) => string> = { cpf: maskCPF, sus: maskCNS, telefone: maskTel, telefone2: maskTel }
type Ordem = "recentes" | "nome"

export default function PacientesPage() {
  const [searchTerm, setSearchTerm] = useState("")
  const [termo, setTermo] = useState("")
  const [origem, setOrigem] = useState<string>("todas")
  const [ordem, setOrdem] = useState<Ordem>("recentes")
  const [pagina, setPagina] = useState(0)
  const [linhas, setLinhas] = useState<MasterPatient[]>([])
  const [total, setTotal] = useState(0)
  const [porOrigem, setPorOrigem] = useState<Record<string, number>>({})
  const [carregando, setCarregando] = useState(true)

  const [selected, setSelected] = useState<MasterPatient | null>(null)
  const [eventos, setEventos] = useState<Evento[] | null>(null)
  const [loadingHistory, setLoadingHistory] = useState(false)
  const [filtro, setFiltro] = useState<Tipo | "todos">("todos")
  const [mostrarTudo, setMostrarTudo] = useState(false)
  const [editando, setEditando] = useState(false)
  const [form, setForm] = useState<Record<string, string>>({})
  const [salvando, setSalvando] = useState(false)

  const supabase = useMemo(() => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!), [])

  useEffect(() => { const t = setTimeout(() => setTermo(searchTerm), 350); return () => clearTimeout(t) }, [searchTerm])
  useEffect(() => { setPagina(0) }, [termo, origem, ordem])

  const comBusca = useCallback((q: any, t: string) => {
    const s = t.trim().replace(/[,()%*\\]/g, " ").replace(/\s+/g, " ")
    if (!s) return q
    const filtros = [`full_name.ilike.%${s}%`, `cpf.ilike.%${s}%`, `sus.ilike.%${s}%`]
    const dig = s.replace(/\D/g, "")
    if (dig.length >= 3) { const p = dig.split("").join("%"); filtros.push(`cpf.ilike.%${p}%`, `sus.ilike.%${p}%`) }
    return q.or(filtros.join(","))
  }, [])

  // Contagem por origem (respeita a busca), para os botões de filtro
  useEffect(() => {
    let vivo = true
    ;(async () => {
      const chaves = Object.keys(ORIGENS).filter(k => k !== "manual")
      const base = () => comBusca(supabase.from("master_patients").select("id", { count: "exact", head: true }), termo)
      const [todas, ...resto] = await Promise.all([base(), ...chaves.map(k => base().eq("origem_cadastro", k))])
      if (!vivo) return
      const m: Record<string, number> = { todas: todas.count ?? 0 }
      chaves.forEach((k, i) => { m[k] = resto[i].count ?? 0 })
      m.manual = Math.max(0, m.todas - chaves.reduce((s, k) => s + m[k], 0))
      setPorOrigem(m)
    })()
    return () => { vivo = false }
  }, [termo, supabase, comBusca])

  // Só a página atual vem do banco
  useEffect(() => {
    let vivo = true
    ;(async () => {
      setCarregando(true)
      try {
        let q = supabase.from("master_patients").select("*", { count: "exact" })
        q = comBusca(q, termo)
        if (origem === "manual") q = q.or("origem_cadastro.is.null,origem_cadastro.eq.manual")
        else if (origem !== "todas") q = q.eq("origem_cadastro", origem)
        q = ordem === "nome" ? q.order("full_name") : q.order("ultima_atualizacao_em", { ascending: false, nullsFirst: false })
        const de = pagina * POR_PAGINA
        const { data, count, error } = await q.range(de, de + POR_PAGINA - 1)
        if (error) throw error
        if (!vivo) return
        if ((data || []).length === 0 && pagina > 0) { setPagina(pagina - 1); return }
        setLinhas((data as MasterPatient[]) || [])
        setTotal(count ?? 0)
      } catch (e) {
        console.error(e)
      } finally {
        if (vivo) setCarregando(false)
      }
    })()
    return () => { vivo = false }
  }, [termo, origem, ordem, pagina, supabase, comBusca])

  const abrir = async (patient: MasterPatient) => {
    setSelected(patient)
    setLoadingHistory(true)
    setEventos(null)
    setFiltro("todos")
    setMostrarTudo(false)
    window.scrollTo({ top: 0 })
    try {
      const cpf = patient.cpf || ""
      const sus = patient.sus || ""
      const nome = patient.full_name
      const porNome = (q: any, col: string) => q.ilike(col, `%${nome}%`).limit(20)

      const exameBase = supabase.from("exam_appointments").select("*")
      const [internacoes, exames, triagens, consultas] = await Promise.all([
        cpf ? supabase.from("patients").select("*").eq("cpf", cpf).order("created_at", { ascending: false }) : porNome(supabase.from("patients").select("*"), "paciente"),
        cpf || sus
          ? exameBase.or([cpf && `cpf.eq.${cpf}`, sus && `sus.eq.${sus}`].filter(Boolean).join(",")).order("exam_date", { ascending: false })
          : porNome(exameBase, "patient_name"),
        cpf ? supabase.from("surgery_triage").select("*").eq("cpf", cpf).order("created_at", { ascending: false }) : porNome(supabase.from("surgery_triage").select("*"), "patient_name"),
        cpf ? supabase.from("consultations").select("*").eq("cpf", cpf).order("created_at", { ascending: false }) : porNome(supabase.from("consultations").select("*"), "patient_name"),
      ])

      const lista: Evento[] = []
      ;(internacoes.data || []).forEach((p: any, i: number) => lista.push({
        id: `i${p.id ?? i}`, tipo: "internacao", iso: paraISO(p.data) || paraISO(p.created_at), hora: p.horario || "",
        titulo: p.procedimento || "Procedimento não informado", detalhe: p.medico || undefined,
        extras: [p.leito && `Leito ${p.leito}`, p.destino && `Destino ${p.destino}`, p.prontuario && `Prontuário ${p.prontuario}`, `Recepcionista: ${p.recepcionista || "Sistema"}`].filter(Boolean) as string[],
      }))
      ;(exames.data || []).forEach((e: any, i: number) => {
        const st = STATUS_EXAME[e.status] || { r: e.status || "—", cor: "bg-slate-100 text-slate-600 border-slate-200" }
        lista.push({
          id: `e${e.id ?? i}`, tipo: "exame", iso: paraISO(e.exam_date), hora: String(e.exam_time || "").slice(0, 5),
          titulo: e.procedure_name || "Exame", detalhe: e.exam_type && e.exam_type !== "SISREG" ? e.exam_type : undefined,
          status: st.r, statusCor: st.cor,
          extras: [e.chave_sisreg && e.chave_sisreg !== "IMPORT_SISREG" && `SISREG ${e.chave_sisreg}`, e.result_delivered && "Resultado entregue", e.is_encaixe && "Encaixe"].filter(Boolean) as string[],
        })
      })
      ;(triagens.data || []).forEach((t: any, i: number) => lista.push({
        id: `t${t.id ?? i}`, tipo: "triagem", iso: paraISO(t.data_triage) || paraISO(t.created_at), hora: "",
        titulo: t.nir_data?.procedimento || "Cirurgia geral",
        status: t.is_launched ? "Lançado" : "Em triagem", statusCor: t.is_launched ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-purple-50 text-purple-700 border-purple-200",
        extras: [t.nir_data?.cirurgiao && `Cirurgião: ${t.nir_data.cirurgiao}`, t.nir_data?.procedencia && `Origem: ${t.nir_data.procedencia}`].filter(Boolean) as string[],
      }))
      ;(consultas.data || []).forEach((c: any, i: number) => lista.push({
        id: `c${c.id ?? i}`, tipo: "consulta", iso: paraISO(c.date) || paraISO(c.created_at), hora: String(c.time || "").slice(0, 5),
        titulo: c.tipo_consulta === "Retorno" ? "Retorno" : "Consulta ambulatorial", detalhe: c.doctor_name || undefined,
        status: c.status || undefined, statusCor: "bg-emerald-50 text-emerald-700 border-emerald-200",
        extras: [`Recepcionista: ${c.receptionist_name || "Sistema"}`],
      }))

      lista.sort((a, b) => (b.iso + b.hora).localeCompare(a.iso + a.hora))
      setEventos(lista)
    } finally {
      setLoadingHistory(false)
    }
  }

  const contagem = useMemo(() => {
    const c: Record<Tipo, { n: number; ultima: string }> = { internacao: { n: 0, ultima: "" }, exame: { n: 0, ultima: "" }, triagem: { n: 0, ultima: "" }, consulta: { n: 0, ultima: "" } }
    eventos?.forEach(e => { c[e.tipo].n++; if (e.iso > c[e.tipo].ultima) c[e.tipo].ultima = e.iso })
    return c
  }, [eventos])

  const visiveis = useMemo(() => (eventos || []).filter(e => filtro === "todos" || e.tipo === filtro), [eventos, filtro])
  const exibidos = mostrarTudo ? visiveis : visiveis.slice(0, 15)
  const porAno = useMemo(() => {
    const m = new Map<string, Evento[]>()
    exibidos.forEach(e => { const y = e.iso ? e.iso.slice(0, 4) : "Sem data"; m.set(y, [...(m.get(y) || []), e]) })
    return [...m.entries()]
  }, [exibidos])

  const CAMPOS_EDICAO = ["full_name", "cpf", "sus", "rg", "data_nascimento", "sexo", "tipagem_sanguinea", "telefone", "telefone2", "email", "estado", "municipio", "cep", "endereco", "bairro", "nome_mae", "nome_pai"] as const

  const iniciarEdicao = () => {
    if (!selected) return
    const f: Record<string, string> = {}
    CAMPOS_EDICAO.forEach(k => { f[k] = String((selected as any)[k] ?? "") })
    f.data_nascimento = paraISO(f.data_nascimento)
    Object.keys(MASCARAS).forEach(k => { f[k] = MASCARAS[k](f[k] || "") })
    setForm(f)
    setEditando(true)
  }

  const salvarEdicao = async () => {
    if (!selected) return
    const nome = (form.full_name || "").trim().toUpperCase()
    if (!nome) { avisar("Informe o nome do paciente."); return }
    setSalvando(true)
    try {
      const v = (k: string) => (form[k] || "").trim() || null
      const dados: Record<string, any> = {}
      CAMPOS_EDICAO.forEach(k => { dados[k] = v(k) })
      dados.full_name = nome
      dados.sus = dados.sus ? dig(dados.sus) : null // o cartão SUS é gravado só com números
      dados.estado = v("estado") || "MA"
      if (dados.municipio) dados.municipio = String(dados.municipio).toUpperCase()
      dados.ultima_atualizacao_em = new Date().toISOString()

      const { error } = await supabase.from("master_patients").update(dados).eq("id", selected.id)
      if (error) throw error

      // Mantém os agendamentos de exame do paciente coerentes (localizados pelo CPF/SUS antigos)
      const chaves = [selected.cpf && `cpf.eq.${selected.cpf}`, selected.sus && `sus.eq.${selected.sus}`].filter(Boolean) as string[]
      if (chaves.length) {
        const { error: e2 } = await supabase.from("exam_appointments")
          .update({ patient_name: nome, cpf: dados.cpf, sus: dados.sus, municipio: dados.municipio, estado: dados.estado })
          .or(chaves.join(","))
        if (e2) console.error("Erro ao sincronizar exames:", e2)
      }

      const novo = { ...selected, ...dados } as MasterPatient
      setSelected(novo)
      setLinhas(l => l.map(x => (x.id === novo.id ? novo : x)))
      setEditando(false)
      avisar("Dados do paciente atualizados.")
    } catch (e: any) {
      avisar(`Erro ao salvar: ${e.message}`)
    } finally {
      setSalvando(false)
    }
  }

  const copiar = async (rotulo: string, v?: string | null) => {
    if (!v) return
    try { await navigator.clipboard.writeText(v); avisar(`${rotulo} copiado.`) } catch { avisar("Não foi possível copiar.") }
  }

  const totalPaginas = Math.max(1, Math.ceil(total / POR_PAGINA))
  const filtrosOrigem = [["todas", "Todas"], ...Object.entries(ORIGENS).map(([k, v]) => [k, v.r])] as [string, string][]

  /* ───────────────────────── DOSSIÊ ───────────────────────── */
  if (selected) {
    const idade = idadeExtenso(selected.data_nascimento)
    const p: any = selected
    const ultimaPassagem = (eventos || []).find(e => e.iso && e.iso <= format(new Date(), "yyyy-MM-dd"))
    return (
      <div className="space-y-5 pb-16 animate-in fade-in slide-in-from-right-4 duration-500">
        <button onClick={() => { setSelected(null); setEventos(null) }} className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-white border border-slate-300 text-sm font-bold text-slate-700 hover:bg-slate-50 shadow-sm">
          <ArrowLeft className="h-4 w-4" /> Voltar para a lista
        </button>

        {/* Hero */}
        <section className="rounded-3xl overflow-hidden shadow-lg shadow-indigo-500/10 border border-indigo-900/10">
          <div className="relative bg-gradient-to-br from-indigo-700 via-indigo-600 to-violet-600 text-white p-6 lg:p-8">
            <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/10 blur-3xl pointer-events-none" />
            <div className="absolute -left-10 -bottom-20 h-56 w-56 rounded-full bg-fuchsia-400/20 blur-3xl pointer-events-none" />
            <div className="relative flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-indigo-200">Dossiê do paciente</p>
                <h2 className="mt-1 text-3xl lg:text-4xl font-bold uppercase leading-tight">{selected.full_name}</h2>
                <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold">
                  {idade && <span className="px-3 py-1 rounded-full bg-white/15 border border-white/20">{idade}</span>}
                  {selected.sexo && <span className="px-3 py-1 rounded-full bg-white/15 border border-white/20">{selected.sexo}</span>}
                  {selected.tipagem_sanguinea && <span className="px-3 py-1 rounded-full bg-rose-500 border border-rose-300/50 inline-flex items-center gap-1"><Heart className="h-3 w-3" />{selected.tipagem_sanguinea}</span>}
                  <span className="px-3 py-1 rounded-full bg-white/15 border border-white/20">Cadastro: {origemDe(selected.origem_cadastro).r}</span>
                  {selected.primeira_visita_em && <span className="px-3 py-1 rounded-full bg-white/15 border border-white/20">Desde {bonito(paraISO(selected.primeira_visita_em))}</span>}
                </div>
              </div>
              <div className="flex gap-3 shrink-0 items-stretch">
                <button onClick={iniciarEdicao} className="rounded-2xl bg-white text-indigo-700 hover:bg-indigo-50 px-5 font-bold text-sm inline-flex items-center gap-2 shadow-sm">
                  <Pencil className="h-4 w-4" /> Editar dados
                </button>
                <div className="rounded-2xl bg-white/15 border border-white/20 backdrop-blur px-6 py-3 text-center min-w-[120px]">
                  <p className="text-3xl font-bold tabular-nums leading-none">{loadingHistory ? "…" : eventos?.length ?? 0}</p>
                  <p className="text-[11px] font-semibold text-indigo-100 mt-1">atendimentos</p>
                </div>
                <div className="rounded-2xl bg-white/15 border border-white/20 backdrop-blur px-6 py-3 text-center min-w-[140px]">
                  <p className="text-lg font-bold leading-none pt-1.5">{loadingHistory ? "…" : ultimaPassagem ? bonito(ultimaPassagem.iso) : "—"}</p>
                  <p className="text-[11px] font-semibold text-indigo-100 mt-2">última passagem</p>
                </div>
              </div>
            </div>
          </div>

          {/* Dados */}
          <div className="bg-white p-6 lg:p-8 grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-8 gap-y-6">
            <Campo icon={IdCard} rotulo="CPF" valor={selected.cpf ? maskCPF(selected.cpf) : null} onCopiar={() => copiar("CPF", selected.cpf)} />
            <Campo icon={FileText} rotulo="Cartão SUS" valor={selected.sus ? maskCNS(selected.sus) : null} onCopiar={() => copiar("Cartão SUS", selected.sus)} />
            <Campo icon={IdCard} rotulo="RG" valor={selected.rg} />
            <Campo icon={CalendarClock} rotulo="Nascimento" valor={selected.data_nascimento ? bonito(paraISO(selected.data_nascimento)) : null} />
            <Campo icon={Phone} rotulo="Telefone" valor={[selected.telefone, selected.telefone2].filter(Boolean).map(t => maskTel(t as string)).join(" · ")} onCopiar={() => copiar("Telefone", selected.telefone)} />
            <Campo icon={Mail} rotulo="E-mail" valor={selected.email} />
            <Campo icon={MapPin} rotulo="Município" valor={[selected.municipio, selected.estado].filter(Boolean).join(" / ")} />
            <Campo icon={MapPin} rotulo="Endereço" valor={[selected.endereco, selected.bairro, selected.cep].filter(Boolean).join(", ")} />
            <Campo icon={User} rotulo="Mãe" valor={selected.nome_mae} />
            <Campo icon={User} rotulo="Pai" valor={selected.nome_pai} />
            <Campo icon={FileText} rotulo="Prontuário" valor={p?.prontuario} />
            <Campo icon={Clock} rotulo="Atualizado" valor={selected.ultima_atualizacao_em ? formatDistanceToNow(parseISO(selected.ultima_atualizacao_em), { locale: ptBR, addSuffix: true }) : null} />
          </div>
        </section>

        {/* Peças por tipo */}
        {!loadingHistory && eventos && (
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
            {(Object.keys(TIPOS) as Tipo[]).map(t => {
              const T = TIPOS[t]; const Icone = T.icon; const ativo = filtro === t
              return (
                <button key={t} onClick={() => setFiltro(ativo ? "todos" : t)} aria-pressed={ativo}
                  className={cn("text-left rounded-3xl p-5 text-white bg-gradient-to-br shadow-md transition-all hover:-translate-y-0.5 hover:shadow-lg", T.tile, contagem[t].n === 0 && "opacity-40 grayscale", ativo && "ring-4 ring-offset-2 ring-slate-800/30")}>
                  <div className="flex items-center justify-between"><Icone className="h-6 w-6 opacity-90" /><span className="text-3xl font-bold tabular-nums leading-none">{contagem[t].n}</span></div>
                  <p className="mt-4 font-bold">{T.plural}</p>
                  <p className="text-xs text-white/80">{contagem[t].ultima ? `última em ${bonito(contagem[t].ultima)}` : "sem registros"}</p>
                </button>
              )
            })}
          </div>
        )}

        {/* Linha do tempo */}
        <section className="bg-white rounded-3xl border border-slate-200/70 shadow-sm p-6 lg:p-8 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-slate-800">Linha do tempo</h3>
              <p className="text-xs text-slate-400 font-medium">{filtro === "todos" ? "Todos os atendimentos, do mais recente ao mais antigo" : TIPOS[filtro].plural}</p>
            </div>
            {filtro !== "todos" && <button onClick={() => setFiltro("todos")} className="h-9 px-3.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 self-start"><X className="h-3.5 w-3.5" /> Mostrar todos</button>}
          </div>

          {loadingHistory ? (
            <div className="py-20 flex flex-col items-center gap-3"><Loader2 className="h-8 w-8 animate-spin text-indigo-500" /><p className="text-xs font-semibold text-slate-400">Reunindo o histórico...</p></div>
          ) : visiveis.length === 0 ? (
            <div className="py-16 text-center"><History className="h-10 w-10 text-slate-200 mx-auto mb-3" /><p className="text-sm font-bold text-slate-500">Sem registro histórico</p><p className="text-xs text-slate-400 mt-1">Este paciente ainda não tem atendimentos neste filtro.</p></div>
          ) : (
            <div className="space-y-6">
              {porAno.map(([ano, lista]) => (
                <div key={ano}>
                  <p className="text-xs font-bold text-slate-400 tracking-wider mb-3">{ano}</p>
                  <ol className="relative border-l-2 border-slate-100 ml-2 space-y-3">
                    {lista.map(e => {
                      const t = TIPOS[e.tipo]; const Icone = t.icon
                      return (
                        <li key={e.id} className="relative pl-6">
                          <span className={cn("absolute -left-[7px] top-5 h-3 w-3 rounded-full ring-4 ring-white", t.ponto)} />
                          <div className="rounded-2xl border border-slate-200 p-4 hover:border-slate-300 hover:shadow-sm transition-all">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold text-slate-800 tabular-nums">{bonito(e.iso)}</span>
                              {e.hora && <span className="text-xs font-semibold text-slate-400 tabular-nums">{e.hora}</span>}
                              <span className={cn("inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[10px] font-bold", t.pill)}><Icone className="h-3 w-3" />{t.r}</span>
                              {e.status && <span className={cn("px-2.5 py-0.5 rounded-full border text-[10px] font-bold", e.statusCor)}>{e.status}</span>}
                            </div>
                            <p className="mt-2 text-[13px] font-bold text-slate-800 uppercase leading-snug">{e.titulo}{e.detalhe && <span className="font-semibold text-slate-500"> · {e.detalhe}</span>}</p>
                            {e.extras.length > 0 && <p className="mt-1 text-xs text-slate-400 font-medium flex flex-wrap gap-x-3 gap-y-0.5">{e.extras.map(x => <span key={x}>{x}</span>)}</p>}
                          </div>
                        </li>
                      )
                    })}
                  </ol>
                </div>
              ))}
              {visiveis.length > 15 && (
                <button onClick={() => setMostrarTudo(v => !v)} className="w-full h-11 rounded-xl border border-slate-300 text-sm font-bold text-slate-700 hover:bg-slate-50">
                  {mostrarTudo ? "Mostrar menos" : `Mostrar todos os ${visiveis.length} atendimentos`}
                </button>
              )}
            </div>
          )}
        </section>

        <Sheet open={editando} onOpenChange={setEditando}>
          <SheetContent side="right" className="w-[520px] sm:max-w-[560px] p-0 bg-slate-50 flex flex-col overflow-hidden">
            <SheetTitle className="sr-only">Editar paciente</SheetTitle>
            <SheetDescription className="sr-only">Altere os dados cadastrais do paciente</SheetDescription>
            <div className="px-6 py-5 bg-white border-b border-slate-200">
              <p className="text-lg font-bold text-slate-800">Editar dados do paciente</p>
              <p className="text-xs text-slate-400 font-medium mt-0.5">A alteração vale para o cadastro e para os agendamentos de exame dele.</p>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <Grupo titulo="Identificação">
                <Entrada rotulo="Nome completo" k="full_name" form={form} setForm={setForm} cheio upper />
                <Entrada rotulo="CPF" k="cpf" form={form} setForm={setForm} />
                <Entrada rotulo="Cartão SUS" k="sus" form={form} setForm={setForm} />
                <Entrada rotulo="RG" k="rg" form={form} setForm={setForm} />
                <Entrada rotulo="Nascimento" k="data_nascimento" form={form} setForm={setForm} type="date" />
                <Entrada rotulo="Sexo" k="sexo" form={form} setForm={setForm} />
                <Entrada rotulo="Tipo sanguíneo" k="tipagem_sanguinea" form={form} setForm={setForm} />
              </Grupo>
              <Grupo titulo="Contato">
                <Entrada rotulo="Telefone" k="telefone" form={form} setForm={setForm} />
                <Entrada rotulo="Telefone 2" k="telefone2" form={form} setForm={setForm} />
                <Entrada rotulo="E-mail" k="email" form={form} setForm={setForm} cheio />
              </Grupo>
              <Grupo titulo="Endereço">
                <Entrada rotulo="UF" k="estado" form={form} setForm={setForm} upper />
                <Entrada rotulo="Município" k="municipio" form={form} setForm={setForm} upper />
                <Entrada rotulo="CEP" k="cep" form={form} setForm={setForm} />
                <Entrada rotulo="Bairro" k="bairro" form={form} setForm={setForm} />
                <Entrada rotulo="Endereço" k="endereco" form={form} setForm={setForm} cheio />
              </Grupo>
              <Grupo titulo="Filiação">
                <Entrada rotulo="Nome da mãe" k="nome_mae" form={form} setForm={setForm} cheio upper />
                <Entrada rotulo="Nome do pai" k="nome_pai" form={form} setForm={setForm} cheio upper />
              </Grupo>
            </div>
            <div className="p-4 bg-white border-t border-slate-200 flex gap-3">
              <button onClick={() => setEditando(false)} className="h-12 px-6 rounded-xl border border-slate-300 text-sm font-bold text-slate-700 hover:bg-slate-50">Cancelar</button>
              <button onClick={salvarEdicao} disabled={salvando} className="flex-1 h-12 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-bold inline-flex items-center justify-center gap-2">
                {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Salvar alterações
              </button>
            </div>
          </SheetContent>
        </Sheet>
      </div>
    )
  }

  /* ───────────────────────── LISTA ───────────────────────── */
  return (
    <div className="space-y-5 pb-16 animate-in fade-in duration-500">
      {/* Cabeçalho */}
      <div className="rounded-3xl overflow-hidden shadow-lg shadow-indigo-500/10 border border-indigo-900/10">
        <div className="relative bg-gradient-to-br from-indigo-700 via-indigo-600 to-violet-600 text-white px-6 py-6 lg:px-8">
          <div className="absolute -right-12 -top-16 h-56 w-56 rounded-full bg-white/10 blur-3xl pointer-events-none" />
          <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="flex items-center gap-4">
              <div className="h-14 w-14 rounded-2xl bg-white/15 border border-white/20 grid place-items-center"><UserCircle2 className="h-7 w-7" /></div>
              <div>
                <h1 className="text-2xl lg:text-3xl font-bold leading-tight">Dossiê do paciente</h1>
                <p className="text-sm text-indigo-100 font-medium">Cadastro unificado e histórico de todos os atendimentos</p>
              </div>
            </div>
            <div className="flex items-center gap-3 rounded-2xl bg-white/15 border border-white/20 px-5 py-3 self-start lg:self-auto">
              <Users className="h-6 w-6 text-indigo-100" />
              <div>
                <p className="text-2xl font-bold tabular-nums leading-none">{(porOrigem.todas ?? 0).toLocaleString("pt-BR")}</p>
                <p className="text-[11px] font-semibold text-indigo-100 mt-0.5">{termo ? "na busca" : "pacientes cadastrados"}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Busca + filtros */}
        <div className="bg-white p-4 lg:p-5 space-y-4">
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
              <input
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder="Buscar por nome, CPF ou cartão SUS"
                className="w-full h-13 py-3.5 pl-12 pr-11 rounded-2xl bg-white border-2 border-slate-200 text-sm font-semibold text-slate-800 outline-none shadow-sm focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/15"
              />
              {searchTerm && <button onClick={() => setSearchTerm("")} aria-label="Limpar busca" className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700"><X className="h-4 w-4" /></button>}
            </div>
            <div className="inline-flex rounded-2xl bg-slate-100 p-1 self-start">
              {([["recentes", "Recentes"], ["nome", "A–Z"]] as const).map(([k, r]) => (
                <button key={k} onClick={() => setOrdem(k)} aria-pressed={ordem === k} className={cn("h-11 px-5 rounded-xl text-xs font-bold transition-all", ordem === k ? "bg-white text-indigo-700 shadow-sm" : "text-slate-500 hover:text-slate-700")}>{r}</button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {filtrosOrigem.map(([k, r]) => {
              const ativo = origem === k
              const n = porOrigem[k]
              if (k !== "todas" && !n && !ativo) return null
              return (
                <button key={k} onClick={() => setOrigem(k)} aria-pressed={ativo}
                  className={cn("h-9 pl-3.5 pr-2.5 rounded-xl text-xs font-bold border inline-flex items-center gap-2.5 transition-all", ativo ? "bg-slate-800 border-slate-800 text-white shadow-sm" : "bg-white border-slate-200 text-slate-600 hover:border-slate-300")}>
                  {r}
                  <span className={cn("min-w-5 h-5 px-1.5 rounded-lg grid place-items-center text-[10px] tabular-nums", ativo ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600")}>{(n ?? 0).toLocaleString("pt-BR")}</span>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* Tabela */}
      {carregando && linhas.length === 0 ? (
        <div className="py-28 flex flex-col items-center gap-3"><Loader2 className="h-9 w-9 animate-spin text-indigo-500" /><p className="text-xs font-semibold text-slate-400">Carregando pacientes...</p></div>
      ) : linhas.length === 0 ? (
        <div className="py-24 bg-white rounded-3xl border border-slate-100 shadow-sm text-center">
          <div className="h-16 w-16 rounded-2xl bg-slate-50 border border-slate-200 grid place-items-center mx-auto mb-4"><Search className="h-7 w-7 text-slate-300" /></div>
          <p className="text-sm font-bold text-slate-600">Nenhum paciente encontrado</p>
          <p className="text-xs text-slate-400 mt-1">Confira a grafia, busque pelo CPF ou mude o filtro de origem.</p>
        </div>
      ) : (
        <div className={cn("bg-white rounded-3xl overflow-hidden border border-slate-200/70 shadow-sm transition-opacity", carregando && "opacity-60")}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm min-w-[960px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold uppercase tracking-widest text-slate-500">
                  <th className="py-3.5 pl-6 pr-4">Paciente</th>
                  <th className="py-3.5 px-4">Documentos</th>
                  <th className="py-3.5 px-4">Nascimento</th>
                  <th className="py-3.5 px-4">Município</th>
                  <th className="py-3.5 px-4 w-32">Origem</th>
                  <th className="py-3.5 px-4 w-40">Atualizado</th>
                  <th className="py-3.5 pl-4 pr-6 w-12" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {linhas.map(r => {
                  const o = origemDe(r.origem_cadastro)
                  const anos = idadeExtenso(r.data_nascimento)
                  return (
                    <tr key={r.id} tabIndex={0} onClick={() => abrir(r)} onKeyDown={e => { if (e.key === "Enter") abrir(r) }}
                      className="group cursor-pointer hover:bg-indigo-50/40 focus:bg-indigo-50/60 outline-none transition-colors">
                      <td className="py-3.5 pl-6 pr-4">
                        <p className="font-bold text-slate-800 uppercase text-[13px] leading-tight group-hover:text-indigo-700">{r.full_name}</p>
                        {(r.sexo || r.telefone) && <p className="text-[11px] text-slate-400 font-medium mt-0.5">{[r.sexo, r.telefone && maskTel(r.telefone)].filter(Boolean).join(" · ")}</p>}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs font-semibold text-slate-600 whitespace-nowrap">
                        {r.cpf ? <p>CPF {maskCPF(r.cpf)}</p> : null}
                        {r.sus ? <p className="text-slate-400">SUS {maskCNS(r.sus)}</p> : null}
                        {!r.cpf && !r.sus && <span className="text-slate-300">—</span>}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {r.data_nascimento ? <><p className="text-xs font-bold text-slate-700 tabular-nums">{bonito(paraISO(r.data_nascimento))}</p>{anos && <p className="text-[11px] text-slate-400 font-semibold">{anos}</p>}</> : <span className="text-slate-300">—</span>}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-semibold text-slate-600 uppercase whitespace-nowrap">{r.municipio ? `${r.municipio} · ${r.estado || "MA"}` : <span className="text-slate-300">—</span>}</td>
                      <td className="py-3.5 px-4"><span className={cn("inline-flex px-2.5 py-1 rounded-full border text-[10px] font-bold", o.pill)}>{o.r}</span></td>
                      <td className="py-3.5 px-4 text-xs text-slate-500 font-medium whitespace-nowrap">{r.ultima_atualizacao_em ? formatDistanceToNow(parseISO(r.ultima_atualizacao_em), { locale: ptBR, addSuffix: true }) : "—"}</td>
                      <td className="py-3.5 pl-4 pr-6"><ChevronRight className="h-4 w-4 text-slate-300 group-hover:text-indigo-500 group-hover:translate-x-0.5 transition-all" /></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div className="bg-slate-50 px-6 py-3 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
            <span className="text-xs text-slate-500 tabular-nums">
              Mostrando <b className="text-slate-800">{(pagina * POR_PAGINA + 1).toLocaleString("pt-BR")}–{Math.min((pagina + 1) * POR_PAGINA, total).toLocaleString("pt-BR")}</b> de <b className="text-slate-800">{total.toLocaleString("pt-BR")}</b>
            </span>
            <div className="flex items-center gap-1.5">
              <button onClick={() => setPagina(n => Math.max(0, n - 1))} disabled={pagina === 0 || carregando} className="h-9 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1 text-slate-700 hover:bg-white disabled:opacity-40"><ChevronLeft className="h-4 w-4" /> Anterior</button>
              <span className="px-2 text-xs text-slate-500 tabular-nums">Página <b className="text-slate-800">{pagina + 1}</b> de {totalPaginas.toLocaleString("pt-BR")}</span>
              <button onClick={() => setPagina(n => Math.min(totalPaginas - 1, n + 1))} disabled={pagina >= totalPaginas - 1 || carregando} className="h-9 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1 text-slate-700 hover:bg-white disabled:opacity-40">Próxima <ChevronRight className="h-4 w-4" /></button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function Campo({ icon: Icon, rotulo, valor, onCopiar }: { icon: any; rotulo: string; valor?: string | null; onCopiar?: () => void }) {
  return (
    <div className="min-w-0 group">
      <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400"><Icon className="h-3.5 w-3.5" />{rotulo}
        {onCopiar && valor && <button onClick={onCopiar} title={`Copiar ${rotulo}`} className="ml-1 p-0.5 rounded text-slate-300 hover:text-indigo-600 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"><Copy className="h-3 w-3" /></button>}
      </p>
      <p className={cn("mt-0.5 text-sm font-bold break-words", valor ? "text-slate-800" : "text-slate-300")}>{valor || "—"}</p>
    </div>
  )
}

function Grupo({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs font-bold text-slate-500 mb-3">{titulo}</p>
      <div className="grid grid-cols-2 gap-3">{children}</div>
    </div>
  )
}

function Entrada({ rotulo, k, form, setForm, cheio, upper, type }: { rotulo: string; k: string; form: Record<string, string>; setForm: (f: Record<string, string>) => void; cheio?: boolean; upper?: boolean; type?: string }) {
  return (
    <label className={cn("block", cheio && "col-span-2")}>
      <span className="text-[11px] font-semibold text-slate-500">{rotulo}</span>
      <input
        type={type || "text"}
        value={form[k] ?? ""}
        inputMode={MASCARAS[k] ? "numeric" : undefined}
        placeholder={k === "cpf" ? "000.000.000-00" : k === "sus" ? "000 0000 0000 0000" : k.startsWith("telefone") ? "(00) 00000-0000" : undefined}
        onChange={e => setForm({ ...form, [k]: MASCARAS[k] ? MASCARAS[k](e.target.value) : upper ? e.target.value.toUpperCase() : e.target.value })}
        className="mt-1 w-full h-11 px-3 rounded-xl bg-white border border-slate-300 text-sm font-semibold text-slate-800 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/15"
      />
    </label>
  )
}
