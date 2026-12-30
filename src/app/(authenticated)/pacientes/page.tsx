"use client"

import { useState, useMemo, useEffect, useCallback, useRef } from "react"
import { createBrowserClient } from "@supabase/ssr"
import {
  Search, User, Phone, MapPin, FileText,
  X, Heart, ArrowLeft, History, Mail, IdCard,
  Clock, Copy, CalendarClock, Pencil, Save, ArrowRight
} from "lucide-react"
import { format, parseISO, isValid, intervalToDuration, formatDistanceToNow } from "date-fns"
import { ptBR } from "date-fns/locale"
import { type MasterPatient } from "@/lib/patient-search"
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet"
import { avisar } from "@/lib/feedback"
import { cn } from "@/lib/utils"
import { FOCO } from "@/components/central-dashboards/ui"
import { CabecalhoPagina, Grade, Bloco, PainelLateral, ICONES, POPUP } from "@/components/pagina"
import { mesmoPaciente } from "@/lib/regras-exames"
import { Listagem, SeloStatus, BotaoOcupado, useDestaque, type TomStatus } from "@/components/listagem"
import { Skeleton } from "@/components/ui/skeleton"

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

const TIPOS: Record<Tipo, { r: string; plural: string; icon: any; ponto: string; pill: string }> = {
  internacao: { r: "Internação", plural: "Internações", icon: ICONES.internacoes, ponto: "bg-muted-foreground", pill: "bg-muted text-foreground border-border" },
  exame: { r: "Exame", plural: "Exames", icon: ICONES.exames, ponto: "bg-muted-foreground", pill: "bg-muted text-foreground border-border" },
  triagem: { r: "Triagem", plural: "Triagens", icon: ICONES.triagem, ponto: "bg-muted-foreground", pill: "bg-muted text-foreground border-border" },
  consulta: { r: "Consulta", plural: "Consultas", icon: ICONES.consulta, ponto: "bg-muted-foreground", pill: "bg-muted text-foreground border-border" },
}

const ORIGENS: Record<string, { r: string; pill: string }> = {
  internacao: { r: "Internação", pill: "bg-muted text-foreground border-border" },
  exames: { r: "Exames", pill: "bg-amber-50 text-amber-700 border-amber-200" },
  triagem: { r: "Triagem", pill: "bg-muted text-foreground border-border" },
  consulta: { r: "Consulta", pill: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  reception_arrival: { r: "Recepção", pill: "bg-muted text-foreground border-border" },
  sisreg_direct: { r: "SISREG", pill: "bg-muted text-foreground border-border" },
  manual: { r: "Manual", pill: "bg-muted text-muted-foreground border-border" },
}
const origemDe = (k?: string | null) => ORIGENS[k || ""] || ORIGENS.manual
const TOM_ORIGEM: Record<string, TomStatus> = { exames: "atencao", consulta: "sucesso" }

const STATUS_EXAME: Record<string, { r: string; cor: string }> = {
  agendado: { r: "Agendado", cor: "bg-muted text-foreground border-border" },
  presente: { r: "Presente", cor: "bg-orange-50 text-orange-700 border-orange-200" },
  realizando: { r: "Realizando", cor: "bg-muted text-foreground border-border" },
  finalizado: { r: "Finalizado", cor: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  falta: { r: "Falta", cor: "bg-rose-50 text-rose-700 border-rose-200" },
  cancelado: { r: "Cancelado", cor: "bg-muted text-muted-foreground border-border" },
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

// Documento incompleto ou corrompido na importação (ex.: "7,00E+14") não identifica ninguém
const cpfValido = (v?: string | null) => (dig(v || "").length === 11 ? dig(v || "") : "")
const susValido = (v?: string | null) => (/^[\d\s]+$/.test(v || "") && dig(v || "").length === 15 ? dig(v || "") : "")
// O mesmo CPF está gravado com pontos em umas tabelas e só com números em outras
const formasCPF = (v?: string | null) => { const d = cpfValido(v); return d ? [d, maskCPF(d)] : [] }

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
  const [erroNome, setErroNome] = useState(false)

  // Busca vinda da barra do topo
  useEffect(() => {
    const aplicar = () => {
      const q = sessionStorage.getItem("hto_busca_global")
      if (!q) return
      sessionStorage.removeItem("hto_busca_global")
      setSearchTerm(q)
    }
    aplicar()
    window.addEventListener("busca-global", aplicar)
    return () => window.removeEventListener("busca-global", aplicar)
  }, [])
  const [erroLista, setErroLista] = useState(false)
  const [recarga, setRecarga] = useState(0)
  const [erroHistorico, setErroHistorico] = useState(false)
  const pedidoHistorico = useRef(0)
  const [destaque, destacar] = useDestaque()
  const alterado = useRef<string | null>(null) // destacado ao voltar para a lista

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
      if (!vivo || [todas, ...resto].some(x => x.error)) return
      const m: Record<string, number> = { todas: todas.count ?? 0 }
      chaves.forEach((k, i) => { m[k] = resto[i].count ?? 0 })
      m.manual = Math.max(0, m.todas - chaves.reduce((s, k) => s + m[k], 0))
      setPorOrigem(m)
    })()
    return () => { vivo = false }
  }, [termo, supabase, comBusca, recarga])

  // Só a página atual vem do banco
  useEffect(() => {
    let vivo = true
    ;(async () => {
      setCarregando(true)
      setErroLista(false)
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
        if (vivo) setErroLista(true)
      } finally {
        if (vivo) setCarregando(false)
      }
    })()
    return () => { vivo = false }
  }, [termo, origem, ordem, pagina, supabase, comBusca, recarga])

  const abrir = async (patient: MasterPatient) => {
    const pedido = ++pedidoHistorico.current
    setErroHistorico(false)
    setSelected(patient)
    setLoadingHistory(true)
    setEventos(null)
    setFiltro("todos")
    setMostrarTudo(false)
    window.scrollTo({ top: 0 })
    try {
      const cpfs = formasCPF(patient.cpf)
      const sus = susValido(patient.sus)
      const nome = patient.full_name.trim().replace(/[%_\\]/g, "\\$&")
      const eu = { patient_name: patient.full_name, cpf: cpfValido(patient.cpf), sus }

      // Procura por documento e por nome exato; homônimos com documento diferente ficam de fora
      const buscar = async (tabela: string, colNome: string, colSus: string | null, ordem: string) => {
        const base = () => supabase.from(tabela).select("*").order(ordem, { ascending: false })
        const respostas = await Promise.all([
          base().ilike(colNome, nome),
          ...(cpfs.length ? [base().in("cpf", cpfs)] : []),
          ...(sus && colSus ? [base().in(colSus, [sus, maskCNS(sus)])] : []),
        ])
        const erro = respostas.find(r => r.error)?.error ?? null
        const unicos = new Map<string, any>()
        respostas.forEach(r => (r.data || []).forEach((x: any) => unicos.set(x.id, x)))
        const data = [...unicos.values()].filter(x => mesmoPaciente(eu, { patient_name: x[colNome], cpf: cpfValido(x.cpf), sus: susValido(colSus ? x[colSus] : "") }))
        return { data, error: erro }
      }

      const [internacoes, exames, triagens, consultas] = await Promise.all([
        buscar("patients", "paciente", "sus", "created_at"),
        buscar("exam_appointments", "patient_name", "sus", "exam_date"),
        buscar("surgery_triage", "patient_name", null, "created_at"),
        buscar("consultations", "patient_name", "sus_card", "created_at"),
      ])

      if (pedido !== pedidoHistorico.current) return
      const falha = [internacoes, exames, triagens, consultas].find(r => r.error)
      if (falha) throw falha.error

      const lista: Evento[] = []
      ;(internacoes.data || []).forEach((p: any, i: number) => lista.push({
        id: `i${p.id ?? i}`, tipo: "internacao", iso: paraISO(p.data) || paraISO(p.created_at), hora: p.horario || "",
        titulo: p.procedimento || "Procedimento não informado", detalhe: p.medico || undefined,
        extras: [p.leito && `Leito ${p.leito}`, p.destino && `Destino ${p.destino}`, p.prontuario && `Prontuário ${p.prontuario}`, `Recepcionista: ${p.recepcionista || "Sistema"}`].filter(Boolean) as string[],
      }))
      ;(exames.data || []).forEach((e: any, i: number) => {
        const st = STATUS_EXAME[e.status] || { r: e.status || "—", cor: "bg-muted text-muted-foreground border-border" }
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
        status: t.is_launched ? "Lançado" : "Em triagem", statusCor: t.is_launched ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-muted text-foreground border-border",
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
    } catch (e) {
      console.error(e)
      if (pedido !== pedidoHistorico.current) return
      setErroHistorico(true)
      avisar("Não foi possível carregar o histórico do paciente.", "erro")
    } finally {
      if (pedido === pedidoHistorico.current) setLoadingHistory(false)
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

  const formInicial = useRef<Record<string, string>>({})

  const iniciarEdicao = () => {
    if (!selected) return
    const f: Record<string, string> = {}
    CAMPOS_EDICAO.forEach(k => { f[k] = String((selected as any)[k] ?? "") })
    f.data_nascimento = paraISO(f.data_nascimento)
    Object.keys(MASCARAS).forEach(k => { f[k] = MASCARAS[k](f[k] || "") })
    formInicial.current = f
    setForm(f)
    setErroNome(false)
    setEditando(true)
  }

  const salvarEdicao = async () => {
    if (!selected || salvando) return
    const nome = (form.full_name || "").trim().toUpperCase()
    if (!nome) { setErroNome(true); avisar("Informe o nome do paciente.", "aviso"); return }
    // Só o que foi alterado é gravado: o resto do cadastro fica exatamente como está
    const mudou = CAMPOS_EDICAO.filter(k => (form[k] || "") !== (formInicial.current[k] || ""))
    if (!mudou.length) { setEditando(false); return }
    if (mudou.includes("cpf") && form.cpf && !cpfValido(form.cpf)) { avisar("CPF incompleto: são 11 números.", "aviso"); return }
    if (mudou.includes("sus") && form.sus && !susValido(form.sus)) { avisar("Cartão SUS incompleto: são 15 números.", "aviso"); return }
    setSalvando(true)
    try {
      const v = (k: string) => (form[k] || "").trim() || null
      const dados: Record<string, any> = {}
      mudou.forEach(k => { dados[k] = v(k) })
      if (dados.full_name) dados.full_name = nome
      if (dados.sus) dados.sus = dig(dados.sus) // o cartão SUS é gravado só com números
      if (dados.municipio) dados.municipio = String(dados.municipio).toUpperCase()

      if (dados.cpf) {
        const { data: outro, error } = await supabase.from("master_patients").select("full_name").in("cpf", formasCPF(dados.cpf)).neq("id", selected.id).limit(1)
        if (error) throw error
        if (outro?.length) { avisar(`Esse CPF já está no cadastro de ${outro[0].full_name}.`, "erro"); return }
      }
      dados.ultima_atualizacao_em = new Date().toISOString()

      const { error } = await supabase.from("master_patients").update(dados).eq("id", selected.id)
      if (error) throw error

      // Leva a alteração aos agendamentos de exame: documento antigo E mesmo nome, para não atingir outra pessoa
      const paraExames: Record<string, any> = {}
      if (dados.full_name) paraExames.patient_name = dados.full_name
      for (const k of ["cpf", "sus", "municipio", "estado"]) if (k in dados) paraExames[k] = dados[k]
      if (paraExames.cpf) paraExames.cpf = dig(paraExames.cpf)
      const cpfs = formasCPF(selected.cpf)
      const susAntigo = susValido(selected.sus)
      if (Object.keys(paraExames).length && (cpfs.length || susAntigo)) {
        const q = supabase.from("exam_appointments").update(paraExames).ilike("patient_name", selected.full_name.trim().replace(/[%_\\]/g, "\\$&"))
        const { error: e2 } = await (cpfs.length ? q.in("cpf", cpfs) : q.eq("sus", susAntigo))
        if (e2) {
          console.error("Erro ao sincronizar exames:", e2)
          avisar("Cadastro salvo, mas os agendamentos de exame não foram atualizados.", "aviso")
        }
      }

      const novo = { ...selected, ...dados } as MasterPatient
      setSelected(novo)
      setLinhas(l => l.map(x => (x.id === novo.id ? novo : x)))
      setEditando(false)
      alterado.current = String(novo.id)
      avisar("Dados do paciente atualizados.", "sucesso")
    } catch (e: any) {
      avisar(`Erro ao salvar: ${e.message}`, "erro")
    } finally {
      setSalvando(false)
    }
  }

  const copiar = async (rotulo: string, v?: string | null) => {
    if (!v) return
    try { await navigator.clipboard.writeText(v); avisar(`${rotulo} copiado.`, "sucesso") } catch { avisar("Não foi possível copiar.", "erro") }
  }

  const filtrosOrigem = [["todas", "Todas"], ...Object.entries(ORIGENS).map(([k, v]) => [k, v.r])] as [string, string][]

  /* ───────────────────────── DOSSIÊ ───────────────────────── */
  if (selected) {
    const idade = idadeExtenso(selected.data_nascimento)
    const p: any = selected
    const ultimaPassagem = (eventos || []).find(e => e.iso && e.iso <= format(new Date(), "yyyy-MM-dd"))
    return (
      <div className="space-y-4 pb-16">
        <CabecalhoPagina icon={ICONES.formulario} titulo="Dossiê do paciente" descricao={selected.full_name}
          acoes={<>
            <button type="button" onClick={() => {
              pedidoHistorico.current++
              setSelected(null); setEventos(null); setLoadingHistory(false)
              if (alterado.current) destacar(alterado.current)
              alterado.current = null
            }} className={cn("inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-card border border-input text-sm font-medium hover:bg-muted", FOCO)}>
              <ArrowLeft aria-hidden className="h-4 w-4" /> Voltar para a lista
            </button>
            <button type="button" onClick={iniciarEdicao} className={cn("h-9 rounded-lg px-4 text-sm font-medium inline-flex items-center gap-2 bg-primary text-primary-foreground hover:bg-primary/90", FOCO)}>
              <Pencil aria-hidden className="h-4 w-4" /> Editar dados
            </button>
          </>} />

        <Grade>
        <Bloco largura={4} className="md:col-span-12 xl:col-span-4 xl:order-2">
          <PainelLateral className="border-0 xl:static xl:max-h-none" icon={ICONES.paciente} titulo={selected.full_name} detalhe={`Cadastro: ${origemDe(selected.origem_cadastro).r}${selected.primeira_visita_em ? ` · desde ${bonito(paraISO(selected.primeira_visita_em))}` : ""}`}>
            <div className="flex flex-wrap gap-2 text-xs font-medium">
              {idade && <span className="px-2.5 py-1 rounded-full border">{idade}</span>}
              {selected.sexo && <span className="px-2.5 py-1 rounded-full border">{selected.sexo}</span>}
              {selected.tipagem_sanguinea && <span className="px-2.5 py-1 rounded-full border border-destructive text-destructive inline-flex items-center gap-1"><Heart aria-hidden className="h-3 w-3" />Sangue {selected.tipagem_sanguinea}</span>}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-x-4 gap-y-3">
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
          </PainelLateral>
        </Bloco>

        <Bloco largura={8}>
        {/* Situação: primeiro item em destaque, os demais filtram a linha do tempo */}
        <section aria-labelledby="titulo-atendimentos" className="rounded-3xl bg-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 id="titulo-atendimentos" className="text-base font-semibold text-foreground">Atendimentos</h3>
            <span className="rounded-full bg-muted px-3 py-1.5 text-xs font-medium">Última passagem: <b className="tabular-nums">{loadingHistory ? "…" : ultimaPassagem ? bonito(ultimaPassagem.iso) : "—"}</b></span>
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-[1.5fr_repeat(4,1fr)]">
            <div className="col-span-2 md:col-span-1 flex items-end justify-between gap-3 rounded-2xl bg-primary p-4 text-primary-foreground">
              <div>
                <p className="text-5xl font-semibold tabular-nums leading-none tracking-tight">{loadingHistory ? "…" : eventos?.length ?? "—"}</p>
                <p className="mt-2 text-sm font-medium">No total</p>
              </div>
              <button type="button" onClick={() => setFiltro("todos")} aria-label="Ver todos os atendimentos" aria-pressed={filtro === "todos"} className="h-11 w-11 shrink-0 grid place-items-center rounded-full bg-white text-primary outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-primary">
                <ArrowRight aria-hidden className="h-5 w-5" />
              </button>
            </div>
            {(Object.keys(TIPOS) as Tipo[]).map(t => {
              const T = TIPOS[t]; const Icone = T.icon; const ativo = filtro === t
              return (
                <button key={t} type="button" onClick={() => setFiltro(ativo ? "todos" : t)} aria-pressed={ativo} disabled={loadingHistory || !eventos}
                  className={cn("min-w-0 text-left rounded-2xl p-3 flex flex-col justify-between gap-3 transition-colors disabled:opacity-60", FOCO, ativo ? "bg-brand-soft text-brand-strong ring-2 ring-primary" : "bg-muted hover:bg-brand-soft")}>
                  <Icone aria-hidden className="h-9 w-9 rounded-full bg-card p-2 text-primary" />
                  <span className="block min-w-0">
                    <span className="block text-3xl font-semibold tabular-nums leading-none">{contagem[t].n}</span>
                    <span className="mt-2 block text-sm font-medium">{T.plural}</span>
                    <span className="block text-xs text-muted-foreground">{contagem[t].ultima ? `última em ${bonito(contagem[t].ultima)}` : "sem registros"}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </section>

        {/* Linha do tempo */}
        <section className="bg-card rounded-3xl p-4 lg:p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-semibold text-foreground">Linha do tempo</h3>
              <p className="text-xs text-muted-foreground font-medium">{filtro === "todos" ? "Todos os atendimentos, do mais recente ao mais antigo" : TIPOS[filtro].plural}</p>
            </div>
            {filtro !== "todos" && <button onClick={() => setFiltro("todos")} className="h-9 px-4 rounded-full bg-muted text-xs font-semibold text-foreground hover:bg-muted inline-flex items-center gap-1.5 self-start"><X className="h-3.5 w-3.5" /> Mostrar todos</button>}
          </div>

          {loadingHistory ? (
            <div role="status" className="space-y-3">
              <span className="sr-only">Reunindo o histórico...</span>
              {[0, 1, 2].map(i => <Skeleton key={i} className="h-24 w-full rounded-lg" />)}
            </div>
          ) : erroHistorico ? (
            <div role="alert" className="py-12 text-center space-y-3">
              <p className="text-sm font-semibold">Não foi possível carregar o histórico</p>
              <p className="text-xs text-muted-foreground">Verifique a conexão e tente novamente.</p>
              <button type="button" onClick={() => abrir(selected)} className={cn("h-10 px-4 rounded-lg border border-input text-sm font-medium hover:bg-muted", FOCO)}>Tentar de novo</button>
            </div>
          ) : visiveis.length === 0 ? (
            <div className="py-16 text-center"><History className="h-10 w-10 text-muted-foreground mx-auto mb-3" /><p className="text-sm font-semibold text-muted-foreground">Sem registro histórico</p><p className="text-xs text-muted-foreground mt-1">Este paciente ainda não tem atendimentos neste filtro.</p></div>
          ) : (
            <div className="space-y-6">
              {porAno.map(([ano, lista]) => (
                <div key={ano}>
                  <p className="text-xs font-semibold text-muted-foreground mb-3">{ano}</p>
                  <ol className="relative border-l-2 border-border ml-2 space-y-3">
                    {lista.map(e => {
                      const t = TIPOS[e.tipo]; const Icone = t.icon
                      return (
                        <li key={e.id} className="relative pl-6">
                          <span className={cn("absolute -left-[7px] top-5 h-3 w-3 rounded-full ring-4 ring-card", t.ponto)} />
                          <div className="rounded-2xl bg-muted p-4">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold text-foreground tabular-nums">{bonito(e.iso)}</span>
                              {e.hora && <span className="text-xs font-semibold text-muted-foreground tabular-nums">{e.hora}</span>}
                              <span className={cn("inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-xs font-semibold", t.pill)}><Icone className="h-3 w-3" />{t.r}</span>
                              {e.status && <span className={cn("px-2.5 py-0.5 rounded-full border text-xs font-semibold", e.statusCor)}>{e.status}</span>}
                            </div>
                            <p className="mt-2 text-sm font-semibold text-foreground leading-snug">{e.titulo}{e.detalhe && <span className="font-semibold text-muted-foreground"> · {e.detalhe}</span>}</p>
                            {e.extras.length > 0 && <p className="mt-1 text-xs text-muted-foreground font-medium flex flex-wrap gap-x-3 gap-y-0.5">{e.extras.map(x => <span key={x}>{x}</span>)}</p>}
                          </div>
                        </li>
                      )
                    })}
                  </ol>
                </div>
              ))}
              {visiveis.length > 15 && (
                <button onClick={() => setMostrarTudo(v => !v)} className="w-full h-11 rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted">
                  {mostrarTudo ? "Mostrar menos" : `Mostrar todos os ${visiveis.length} atendimentos`}
                </button>
              )}
            </div>
          )}
        </section>
        </Bloco>
        </Grade>

        <Sheet open={editando} onOpenChange={o => { if (!salvando) setEditando(o) }}>
          <SheetContent side="right" className={POPUP}>
            <SheetTitle className="sr-only">Editar paciente</SheetTitle>
            <SheetDescription className="sr-only">Altere os dados cadastrais do paciente</SheetDescription>
            <div className="px-6 py-5 bg-card border-b border-border">
              <p className="text-lg font-semibold text-foreground">Editar dados do paciente</p>
              <p className="text-xs text-muted-foreground font-medium mt-0.5">A alteração vale para o cadastro e para os agendamentos de exame dele.</p>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <Grupo titulo="Identificação">
                <Entrada rotulo="Nome completo" k="full_name" form={form} setForm={setForm} cheio upper erro={erroNome && !(form.full_name || "").trim() ? "Informe o nome do paciente." : undefined} />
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
            <div className="p-4 bg-card border-t border-border flex gap-3">
              <button type="button" onClick={() => setEditando(false)} disabled={salvando} className={cn("h-10 px-4 rounded-lg border border-border text-sm font-semibold text-foreground hover:bg-muted disabled:opacity-50", FOCO)}>Cancelar</button>
              <BotaoOcupado ocupado={salvando} onClick={salvarEdicao} className="flex-1 h-10 rounded-lg">
                <Save aria-hidden className="h-4 w-4" /> Salvar alterações
              </BotaoOcupado>
            </div>
          </SheetContent>
        </Sheet>
      </div>
    )
  }

  /* ───────────────────────── LISTA ───────────────────────── */
  const limpar = () => { setSearchTerm(""); setTermo(""); setOrigem("todas") }
  const filtrosAtivos = [termo && `Busca: ${termo}`, origem !== "todas" && `Origem: ${origemDe(origem).r}`].filter(Boolean) as string[]
  const iconeOrigem: Record<string, any> = { todas: ICONES.pacientes, internacao: ICONES.internacoes, exames: ICONES.exames, triagem: ICONES.triagem, consulta: ICONES.consulta, reception_arrival: ICONES.chegada, sisreg_direct: ICONES.importar, manual: ICONES.editar }
  return (
    <div className="space-y-4 pb-16">
      <CabecalhoPagina icon={ICONES.pacientes} titulo="Dossiê do paciente" descricao="Cadastro unificado e histórico de todos os atendimentos" />

      {/* Faixa compacta: total e origens do cadastro, que filtram a lista */}
      <nav aria-label="Origem do cadastro" className="grid grid-cols-[repeat(auto-fit,minmax(7.25rem,1fr))] gap-2">
        {filtrosOrigem.map(([k, r]) => {
          const ativo = origem === k
          const n = porOrigem[k]
          if (k !== "todas" && !n && !ativo) return null
          const Icone = iconeOrigem[k]
          return (
            <button key={k} type="button" onClick={() => setOrigem(ativo ? "todas" : k)} aria-pressed={ativo}
              className={cn("flex min-w-0 items-center gap-3 rounded-2xl p-3 text-left transition-colors", FOCO, ativo ? "bg-primary text-primary-foreground" : "bg-card hover:bg-brand-soft")}>
              <Icone aria-hidden className={cn("h-10 w-10 shrink-0 rounded-xl p-2.5", ativo ? "bg-white text-primary" : "bg-brand-soft text-primary")} />
              <span className="min-w-0">
                <span className="block text-xl font-semibold tabular-nums leading-tight">{n === undefined && k === "todas" ? "…" : (n ?? 0).toLocaleString("pt-BR")}</span>
                <span className="block truncate text-xs font-medium">{k === "todas" ? (termo ? "Na busca" : "Todos") : r}</span>
              </span>
            </button>
          )
        })}
      </nav>

      <div className="overflow-hidden rounded-3xl bg-card">
          <div className="flex flex-wrap items-center gap-3 p-4">
            <h2 className="text-base font-semibold text-foreground">Pacientes</h2>
            {origem !== "todas" && (
              <button type="button" onClick={() => setOrigem("todas")} className={cn("inline-flex h-9 items-center gap-1.5 rounded-full bg-brand-soft px-4 text-xs font-semibold text-brand-strong", FOCO)}>
                {origemDe(origem).r} <X aria-hidden className="h-3.5 w-3.5" />
              </button>
            )}
            <div className="relative order-last w-full min-w-0 sm:order-none sm:ml-auto sm:w-80">
              <Search aria-hidden className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input value={searchTerm} onChange={e => setSearchTerm(e.target.value)} placeholder="Buscar por nome, CPF ou cartão SUS" aria-label="Buscar paciente"
                className="w-full h-10 pl-10 pr-11 rounded-full bg-muted border border-input text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" />
              {searchTerm && <button type="button" onClick={() => setSearchTerm("")} aria-label="Limpar busca" className={cn("absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-full text-muted-foreground hover:text-foreground", FOCO)}><X className="h-4 w-4" /></button>}
            </div>
            <div className="ml-auto flex gap-1.5 sm:ml-0">
              {([["recentes", "Recentes"], ["nome", "A–Z"]] as const).map(([k, r]) => (
                <button key={k} type="button" onClick={() => setOrdem(k)} aria-pressed={ordem === k} className={cn("h-9 px-4 rounded-full text-sm font-medium transition-colors", FOCO, ordem === k ? "bg-primary text-primary-foreground" : "bg-muted text-foreground hover:bg-brand-soft")}>{r}</button>
              ))}
            </div>
          </div>

          <Listagem<MasterPatient>
            className="rounded-none border-0 border-t"
            rotulo="Pacientes"
            itens={linhas}
            chave={r => String(r.id)}
            nome={r => r.full_name || "Sem nome"}
            meta={r => [idadeExtenso(r.data_nascimento), r.sexo].filter(Boolean).join(" · ") || "—"}
            colunas={[
              { id: "cpf", titulo: "CPF", celula: r => <span className="whitespace-nowrap">{r.cpf ? maskCPF(r.cpf) : "—"}</span> },
              { id: "sus", titulo: "Cartão SUS", prioridade: 2, celula: r => r.sus ? maskCNS(r.sus) : "—" },
              { id: "nascimento", titulo: "Nascimento", prioridade: 3, celula: r => r.data_nascimento ? bonito(paraISO(r.data_nascimento)) : "—" },
              { id: "telefone", titulo: "Telefone", prioridade: 2, celula: r => r.telefone ? maskTel(r.telefone) : "—" },
              { id: "municipio", titulo: "Município", prioridade: 2, celula: r => r.municipio ? `${r.municipio} · ${r.estado || "MA"}` : "—" },
              { id: "origem", titulo: "Origem", celula: r => <SeloStatus rotulo={origemDe(r.origem_cadastro).r} tom={TOM_ORIGEM[r.origem_cadastro || ""] ?? "neutro"} /> },
              { id: "atualizado", titulo: "Atualizado", prioridade: 3, celula: r => r.ultima_atualizacao_em ? formatDistanceToNow(parseISO(r.ultima_atualizacao_em), { locale: ptBR, addSuffix: true }) : "—" },
            ]}
            acoes={r => [{ rotulo: "Abrir dossiê", icon: ICONES.ver, onClick: () => abrir(r) }]}
            onAbrir={abrir}
            destaque={destaque}
            paginacao={{ pagina: pagina + 1, porPagina: POR_PAGINA, total, onPagina: n => { if (!carregando) setPagina(n - 1) } }}
            carregando={carregando}
            atualizando={searchTerm !== termo}
            erro={erroLista}
            onTentarNovamente={() => setRecarga(n => n + 1)}
            vazio={{
              titulo: "Nenhum paciente encontrado",
              dica: filtrosAtivos.length ? "Confira a grafia, busque pelo CPF ou mude o filtro de origem." : "Ainda não há pacientes cadastrados.",
              filtros: filtrosAtivos,
              acao: filtrosAtivos.length ? { rotulo: "Limpar filtros", onClick: limpar } : undefined,
            }}
          />
      </div>
    </div>
  )
}

function Campo({ icon: Icon, rotulo, valor, onCopiar }: { icon: any; rotulo: string; valor?: string | null; onCopiar?: () => void }) {
  return (
    <div className="min-w-0 group">
      <p className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground"><Icon className="h-3.5 w-3.5" />{rotulo}
        {onCopiar && valor && <button onClick={onCopiar} title={`Copiar ${rotulo}`} aria-label={`Copiar ${rotulo}`} className="ml-1 inline-flex h-7 w-7 items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:opacity-100 rounded text-muted-foreground hover:text-foreground opacity-100 lg:opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"><Copy className="h-3 w-3" /></button>}
      </p>
      <p className={cn("mt-0.5 text-sm font-semibold break-words", valor ? "text-foreground" : "text-muted-foreground")}>{valor || "—"}</p>
    </div>
  )
}

function Grupo({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs font-semibold text-muted-foreground mb-3">{titulo}</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{children}</div>
    </div>
  )
}

function Entrada({ rotulo, k, form, setForm, cheio, upper, type, erro }: { rotulo: string; k: string; form: Record<string, string>; setForm: (f: Record<string, string>) => void; cheio?: boolean; upper?: boolean; type?: string; erro?: string }) {
  return (
    <label className={cn("block", cheio && "sm:col-span-2")}>
      <span className="text-xs font-semibold text-muted-foreground">{rotulo}</span>
      <input
        type={type || "text"}
        value={form[k] ?? ""}
        aria-invalid={!!erro}
        inputMode={MASCARAS[k] ? "numeric" : undefined}
        placeholder={k === "cpf" ? "000.000.000-00" : k === "sus" ? "000 0000 0000 0000" : k.startsWith("telefone") ? "(00) 00000-0000" : undefined}
        onChange={e => setForm({ ...form, [k]: MASCARAS[k] ? MASCARAS[k](e.target.value) : upper ? e.target.value.toUpperCase() : e.target.value })}
        className="mt-1 w-full h-10 px-3 rounded-lg bg-card border border-input text-sm font-semibold text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 aria-invalid:border-destructive"
      />
      {erro && <span role="alert" className="mt-1 block text-xs font-medium text-destructive">{erro}</span>}
    </label>
  )
}
