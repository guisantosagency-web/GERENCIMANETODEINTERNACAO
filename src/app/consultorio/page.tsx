"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { createBrowserClient } from "@supabase/ssr"
import { format, differenceInYears, differenceInMinutes, parseISO } from "date-fns"
import { ptBR } from "date-fns/locale"
import {
  Stethoscope, Loader2, LogOut, Play, Volume2, UserMinus, CheckCircle2,
  RotateCcw, Users, UserRound, RefreshCw, ChevronDown, ChevronUp, ArrowLeftRight,
  Clock, Zap, Timer, FolderOpen, Calendar, FlaskConical, Activity,
} from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { BoasVindas } from "@/components/boas-vindas"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { consultorioDoUsuario, ehPrioridade, ordenarFila } from "@/lib/consultorio"
import { cn } from "@/lib/utils"
import { ehPacienteTeste } from "@/lib/paciente-teste"

import { avisar, confirmar } from "@/lib/feedback"
// ============================================================
// CONSULTÓRIO — tela do médico (contas consultorio01, 02, 03...).
// O consultório vem da conta; o médico só escolhe quem é ele.
// Mostra os pacientes dele que a recepção confirmou a chegada hoje,
// na ordem de chamada (alterna prioridade e normal).
// ============================================================

type Plantao = { nome: string; especialidade: string }
type Medico = { id: string; name: string; specialty?: string; plantao?: Plantao }

const ehPlantonista = (m: { name: string }) => /PLANTON/i.test(m.name || "")
// Quem de fato atende: o plantonista identificado ou o próprio médico
const nomeReal = (m: Medico) => (m.plantao ? m.plantao.nome : m.name)
const espReal = (m: Medico) => (m.plantao ? m.plantao.especialidade : m.specialty || "")

type Consulta = {
  id: string
  patient_name: string
  cpf?: string | null
  birth_date: string | null
  status: string
  tipo_consulta: string | null
  priority: string | null
  arrival_time: string | null
  called_at: string | null
  call_count: number | null
  consultorio: string | null
  encaixe?: boolean | null
}

const MEDICO_KEY = "hto_consultorio_medico"
const ATUALIZAR_MS = 10000

function hojeLocal() {
  return format(new Date(), "yyyy-MM-dd")
}

function idade(birth: string | null) {
  if (!birth) return null
  try {
    const n = differenceInYears(new Date(), parseISO(birth))
    return Number.isFinite(n) ? n : null
  } catch {
    return null
  }
}

// Minutos desde um instante (para espera na fila e duração do atendimento)
function minutosDesde(iso: string | null, agora: Date) {
  if (!iso) return null
  const n = differenceInMinutes(agora, new Date(iso))
  return Number.isFinite(n) ? Math.max(0, n) : null
}
function duracao(min: number | null) {
  if (min === null) return "--"
  if (min < 60) return `${min} min`
  return `${Math.floor(min / 60)}h${String(min % 60).padStart(2, "0")}`
}
// Verde até 20 min, amarelo até 40, vermelho depois
function corEspera(min: number | null) {
  if (min === null) return "bg-slate-100 text-slate-500 border-slate-200"
  if (min >= 40) return "bg-rose-50 text-rose-700 border-rose-200"
  if (min >= 20) return "bg-amber-50 text-amber-700 border-amber-200"
  return "bg-emerald-50 text-emerald-700 border-emerald-200"
}

function hora(iso: string | null) {
  return iso ? format(new Date(iso), "HH:mm") : "--:--"
}

function SeletorMedico({ medicos, onEscolher }: { medicos: any[]; onEscolher: (m: any) => void }) {
  const [busca, setBusca] = useState("")
  const sem = (t: string) => (t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  const lista = medicos.filter(m => sem(`${m.name} ${m.specialty || ""}`).includes(sem(busca)))
  return (
    <main className="mx-auto w-full max-w-[1500px] px-4 sm:px-8 py-6">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-5">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">Qual profissional está acessando esta conta?</h2>
          <p className="text-sm text-slate-500 mt-1">Os pacientes confirmados pela recepção para você aparecem em seguida. <b className="text-slate-600">{medicos.length}</b> profissionais.</p>
        </div>
        <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar por nome ou especialidade…" autoFocus
          className="h-12 w-full md:w-96 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium outline-none focus:border-teal-400 focus:ring-4 focus:ring-teal-100" />
      </div>
      {medicos.length === 0 ? (
        <p className="text-center text-sm text-slate-400">Nenhum médico cadastrado.</p>
      ) : lista.length === 0 ? (
        <p className="text-center text-sm text-slate-400 py-10">Nenhum profissional encontrado para “{busca}”.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3">
          {lista.map(m => (
            <button key={m.id} onClick={() => onEscolher(m)}
              className="group flex items-center gap-3 p-3.5 bg-white rounded-2xl border border-slate-100 shadow-sm hover:border-teal-300 hover:shadow-md hover:-translate-y-0.5 transition-all text-left">
              <div className="h-11 w-11 rounded-xl bg-teal-50 text-teal-600 group-hover:bg-teal-600 group-hover:text-white transition-colors flex items-center justify-center shrink-0">
                <UserRound className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                {ehPlantonista(m) && <span className="inline-block mb-0.5 px-1.5 py-px rounded bg-amber-100 text-amber-700 text-[9px] font-bold tracking-wide">PLANTÃO · informar médico</span>}
                <p className="font-bold text-slate-800 uppercase truncate text-sm">{m.name}</p>
                <p className="text-[11px] font-semibold text-slate-400 uppercase truncate">{m.specialty || "Clínica geral"}</p>
              </div>
            </button>
          ))}
        </div>
      )}
    </main>
  )
}

function PlantonistaDialog({ base, medicos, onClose, onConfirmar }: { base: Medico | null; medicos: Medico[]; onClose: () => void; onConfirmar: (m: Medico, p: Plantao) => void }) {
  const [busca, setBusca] = useState("")
  const [outro, setOutro] = useState(false)
  const [nome, setNome] = useState("")
  const [esp, setEsp] = useState("")
  useEffect(() => { if (base) { setBusca(""); setOutro(false); setNome(""); setEsp("") } }, [base])
  const sem = (t: string) => (t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  const lista = medicos.filter(m => sem(`${m.name} ${m.specialty || ""}`).includes(sem(busca)))
  const campo = "h-12 w-full rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium outline-none focus:border-teal-400 focus:ring-4 focus:ring-teal-100"
  return (
    <Dialog open={!!base} onOpenChange={o => !o && onClose()}>
      <DialogContent className="w-[95vw] sm:max-w-[1040px] p-0 overflow-hidden rounded-3xl bg-white border-slate-200">
        <div className="px-8 py-6 bg-amber-50 border-b border-amber-100">
          <DialogTitle className="text-2xl font-bold text-slate-800">Quem é o plantonista de hoje?</DialogTitle>
          <DialogDescription className="text-sm font-medium text-slate-500 mt-1">Informe o médico e a especialidade para ficar registrado quem está atendendo no plantão.</DialogDescription>
        </div>
        <div className="p-8 space-y-5">
          {!outro ? (
            <>
              <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar na lista de médicos…" autoFocus className={campo} />
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[52vh] overflow-y-auto pr-1">
                {lista.map(m => (
                  <button key={m.id} onClick={() => base && onConfirmar(base, { nome: m.name, especialidade: m.specialty || "" })}
                    className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-100 bg-slate-50 hover:bg-white hover:border-teal-300 hover:shadow-sm transition text-left">
                    <span className="h-10 w-10 rounded-xl bg-teal-50 text-teal-600 grid place-items-center shrink-0"><UserRound className="h-5 w-5" /></span>
                    <span className="min-w-0"><b className="block text-sm text-slate-800 uppercase truncate">{m.name}</b><span className="block text-[11px] font-semibold text-slate-400 uppercase truncate">{m.specialty || "Clínica geral"}</span></span>
                  </button>
                ))}
                {lista.length === 0 && <p className="sm:col-span-2 text-center text-sm text-slate-400 py-6">Ninguém encontrado na lista.</p>}
              </div>
              <button onClick={() => setOutro(true)} className="group w-full h-16 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 text-white text-base font-bold shadow-lg shadow-amber-500/30 hover:from-amber-600 hover:to-orange-600 hover:-translate-y-0.5 transition-all flex items-center justify-center gap-3 ring-4 ring-amber-100">
                <span className="h-9 w-9 rounded-xl bg-white/25 grid place-items-center"><UserRound className="h-5 w-5" /></span>
                O plantonista não está na lista? Clique aqui e informe nome e especialidade
                <ArrowLeftRight className="h-5 w-5 opacity-80 group-hover:translate-x-1 transition-transform rotate-0" />
              </button>
            </>
          ) : (
            <>
              <label className="block"><span className="text-xs font-bold text-slate-500">Nome do médico *</span>
                <input value={nome} onChange={e => setNome(e.target.value.toUpperCase())} placeholder="Ex.: DR JOÃO SILVA" autoFocus className={campo + " mt-1"} /></label>
              <label className="block"><span className="text-xs font-bold text-slate-500">Especialidade *</span>
                <input value={esp} onChange={e => setEsp(e.target.value.toUpperCase())} placeholder="Ex.: ORTOPEDIA E TRAUMATOLOGIA" className={campo + " mt-1"} /></label>
              <div className="flex gap-3 pt-1">
                <button onClick={() => setOutro(false)} className="h-12 px-5 rounded-xl border border-slate-200 text-sm font-bold text-slate-600 hover:bg-slate-50">Voltar à lista</button>
                <button disabled={!nome.trim() || !esp.trim()} onClick={() => base && onConfirmar(base, { nome: nome.trim(), especialidade: esp.trim() })}
                  className="flex-1 h-12 rounded-xl bg-teal-600 text-white text-sm font-bold hover:bg-teal-700 disabled:opacity-40 disabled:cursor-not-allowed">Confirmar plantonista</button>
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

export default function ConsultorioPage() {
  const router = useRouter()
  const supabase = useMemo(
    () => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!),
    [],
  )

  const [consultorio, setConsultorio] = useState<string | null>(null)
  const [medicos, setMedicos] = useState<Medico[]>([])
  const [medico, setMedico] = useState<Medico | null>(null)
  const [consultas, setConsultas] = useState<Consulta[]>([])
  const [carregando, setCarregando] = useState(true)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [verFinalizados, setVerFinalizados] = useState(false)
  const [agora, setAgora] = useState(new Date())
  const [dossie, setDossie] = useState<Consulta | null>(null)
  const [pendentePlantao, setPendentePlantao] = useState<Medico | null>(null)
  const [boasVindas, setBoasVindas] = useState<Medico | null>(null)
  useEffect(() => {
    if (!boasVindas) return
    const t = setTimeout(() => setBoasVindas(null), 3600)
    return () => clearTimeout(t)
  }, [boasVindas])

  // Sessão: só contas de consultório usam esta tela
  useEffect(() => {
    const salvo = localStorage.getItem("hto_user")
    const user = salvo ? JSON.parse(salvo) : null
    if (!user) { router.replace("/"); return }
    const c = consultorioDoUsuario(user.username)
    if (!c) { router.replace("/dashboard"); return }
    setConsultorio(c)
    const m = sessionStorage.getItem(MEDICO_KEY)
    if (m) setMedico(JSON.parse(m))
  }, [router])

  useEffect(() => {
    const t = setInterval(() => setAgora(new Date()), 15000)
    return () => clearInterval(t)
  }, [])

  // Lista de médicos
  useEffect(() => {
    if (!consultorio) return
    supabase.from("doctors").select("id, name, specialty").order("name").then(({ data }) => {
      setMedicos(data || [])
      setCarregando(false)
    })
  }, [consultorio, supabase])

  const carregarFila = useCallback(async () => {
    if (!medico) return
    const { data, error } = await supabase
      .from("consultations")
      // "*" e não a lista de colunas: assim a fila não quebra se a coluna "encaixe" (script 016) ainda não existir
      .select("*")
      .eq("doctor_id", medico.id)
      .eq("date", hojeLocal())
      .not("arrival_time", "is", null)
    if (error) {
      console.error(error)
      return
    }
    setConsultas((data || []) as Consulta[])
  }, [medico, supabase])

  useEffect(() => {
    if (!medico) return
    carregarFila()
    const t = setInterval(carregarFila, ATUALIZAR_MS)
    return () => clearInterval(t)
  }, [medico, carregarFila])

  const escolherMedico = (m: Medico | null) => {
    setMedico(m)
    setConsultas([])
    if (m) setBoasVindas(m)
    if (m) sessionStorage.setItem(MEDICO_KEY, JSON.stringify(m))
    else sessionStorage.removeItem(MEDICO_KEY)
  }

  const sair = () => {
    sessionStorage.removeItem(MEDICO_KEY)
    localStorage.removeItem("hto_user")
    document.cookie = "hto_session=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT"
    window.location.href = "/"
  }

  // ---------- Fila ----------
  const emAtendimento = consultas
    .filter(c => c.status === "Em Atendimento")
    .sort((a, b) => (b.called_at || "").localeCompare(a.called_at || ""))

  const finalizados = consultas
    .filter(c => c.status !== "Presente" && c.status !== "Em Atendimento")
    .sort((a, b) => (b.called_at || b.arrival_time || "").localeCompare(a.called_at || a.arrival_time || ""))

  // Quem foi chamado por último define se agora é a vez da prioridade ou do normal
  const ultimaChamada = consultas
    .filter(c => c.called_at)
    .sort((a, b) => (b.called_at || "").localeCompare(a.called_at || ""))[0]
  const ultimaFoiPrioridade = ultimaChamada ? ehPrioridade(ultimaChamada.priority) : null

  const aguardando = ordenarFila(consultas.filter(c => c.status === "Presente"), ultimaFoiPrioridade)

  const aguardandoReais = aguardando.filter(c => !ehPacienteTeste(c.patient_name, c.cpf))
  const esperas = aguardandoReais.map(c => minutosDesde(c.arrival_time, agora)).filter((n): n is number => n !== null)
  const esperaMedia = esperas.length ? Math.round(esperas.reduce((a, b) => a + b, 0) / esperas.length) : null
  const vezDe = ultimaFoiPrioridade === null ? "prioridade" : ultimaFoiPrioridade ? "normal" : "prioridade"

  // ---------- Ações ----------
  async function chamar(c: Consulta) {
    if (!consultorio || !medico) return
    setOcupado(c.id)
    try {
      // O painel da TV lê só estes campos. Encaixe é chamado como qualquer paciente:
      // não incluir nada sobre "encaixe" aqui.
      const { error: errCham } = await supabase.from("chamadas").insert({
        tipo: c.tipo_consulta === "Retorno" ? "retorno" : "consulta",
        paciente: c.patient_name.toUpperCase(),
        consultorio,
        referencia_ids: [c.id],
        chamado_por: medico.plantao ? `${medico.plantao.nome} (PLANTONISTA)` : medico.name,
      })
      if (errCham) {
        console.error(errCham)
        avisar("Não foi possível enviar a chamada para o painel.")
        return
      }
      const { error } = await supabase.from("consultations").update({
        status: "Em Atendimento",
        called_at: new Date().toISOString(),
        call_count: (c.call_count || 0) + 1,
        consultorio,
        updated_at: new Date().toISOString(),
      }).eq("id", c.id)
      if (error) {
        console.error(error)
        avisar("A chamada foi para o painel, mas não foi possível atualizar o paciente.")
      }
      await carregarFila()
    } finally {
      setOcupado(null)
    }
  }

  async function mudarStatus(c: Consulta, campos: Record<string, unknown>, pergunta?: string) {
    if (pergunta && !(await confirmar(pergunta))) return
    setOcupado(c.id)
    try {
      const { error } = await supabase
        .from("consultations")
        .update({ ...campos, updated_at: new Date().toISOString() })
        .eq("id", c.id)
      if (error) {
        console.error(error)
        avisar("Não foi possível atualizar o paciente.")
      }
      await carregarFila()
    } finally {
      setOcupado(null)
    }
  }

  const faltou = (c: Consulta) =>
    mudarStatus(c, { status: "Falta", destination: "Falta" }, `Confirmar que ${c.patient_name} foi chamado(a) e não compareceu?`)
  const atendido = (c: Consulta) => mudarStatus(c, { status: "Atendido" })
  const voltarParaFila = (c: Consulta) => mudarStatus(c, { status: "Presente", destination: null })

  // ---------- Telas ----------
  if (!consultorio || carregando) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F7F9]">
        <Loader2 className="h-10 w-10 animate-spin text-teal-500" />
      </div>
    )
  }

  const cabecalho = (
    <header className="relative overflow-hidden bg-gradient-to-br from-[#06292a] via-teal-800 to-teal-600 text-white shadow-lg">
      <div className="absolute inset-0 opacity-[0.07]" style={{ backgroundImage: "radial-gradient(#fff 1px, transparent 1px)", backgroundSize: "22px 22px" }} />
      <div className="absolute -right-24 -top-32 h-72 w-72 rounded-full bg-emerald-300/20 blur-3xl" />
      <div className="relative max-w-[1500px] mx-auto px-4 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex items-center gap-5 min-w-0">
          <div className="flex items-center gap-3 shrink-0">
            <div className="h-14 w-14 rounded-2xl bg-white/12 border border-white/20 grid place-items-center backdrop-blur-sm"><Stethoscope className="h-7 w-7" /></div>
            <div className="leading-tight">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-teal-200">HTO Caxias</p>
              <h1 className="text-2xl font-bold uppercase tracking-tight">{consultorio}</h1>
            </div>
          </div>
          {medico && (
            <>
              <span className="hidden md:block h-12 w-px bg-white/20" />
              <div className="hidden md:flex items-center gap-3 min-w-0">
                <div className="h-11 w-11 rounded-full bg-white text-teal-700 grid place-items-center shrink-0 shadow-md"><UserRound className="h-5 w-5" /></div>
                <div className="min-w-0 leading-tight">
                  {medico.plantao && <span className="inline-block mb-0.5 px-2 py-px rounded bg-amber-400 text-amber-950 text-[9px] font-bold tracking-widest">PLANTONISTA</span>}
                  <p className="font-bold uppercase truncate">{nomeReal(medico)}</p>
                  <p className="text-xs font-semibold text-teal-100 uppercase truncate">{espReal(medico) || "Clínica geral"}</p>
                </div>
              </div>
            </>
          )}
          {!medico && <p className="hidden md:block text-sm text-teal-100 font-medium">Selecione o profissional</p>}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="hidden md:flex items-center gap-3 bg-white/10 border border-white/15 rounded-2xl px-4 py-2 backdrop-blur-sm">
            <Clock className="h-5 w-5 text-teal-200" />
            <div className="leading-tight text-right">
              <p className="text-2xl font-bold tabular-nums">{format(agora, "HH:mm")}</p>
              <p className="text-[11px] text-teal-100 font-semibold capitalize">{format(agora, "EEEE, dd 'de' MMMM", { locale: ptBR })}</p>
            </div>
          </div>
          {medico && (
            <button onClick={() => escolherMedico(null)} className="h-12 px-4 rounded-xl bg-white/12 hover:bg-white/22 border border-white/20 text-sm font-bold flex items-center gap-2 transition-colors">
              <ArrowLeftRight className="h-4 w-4" /> <span className="hidden sm:inline">Trocar profissional</span>
            </button>
          )}
          <button onClick={sair} className="h-12 px-4 rounded-xl bg-white/12 hover:bg-rose-500 border border-white/20 text-sm font-bold flex items-center gap-2 transition-colors">
            <LogOut className="h-4 w-4" /> <span className="hidden sm:inline">Sair</span>
          </button>
        </div>
      </div>
      <div className="h-1 bg-gradient-to-r from-emerald-300 via-teal-300 to-emerald-300 opacity-70" />
    </header>
  )

  // 1. Seleção do profissional
  if (!medico) {
    return (
      <div className="min-h-screen bg-[#F4F7F9]">
        {boasVindas && <BoasVindas nome={nomeReal(boasVindas)} detalhe={espReal(boasVindas)} selo={boasVindas.plantao ? "PLANTONISTA DE HOJE" : undefined}
          onFechar={() => setBoasVindas(null)} rodape="Abrindo sua fila… toque para continuar"
          mensagem={<>Tenha um ótimo trabalho no <b>HTO Caxias</b>.<br />É um prazer contar com você no atendimento de excelência aos nossos pacientes.</>} />}
        {cabecalho}
        <SeletorMedico medicos={medicos} onEscolher={(m: Medico) => (ehPlantonista(m) ? setPendentePlantao(m) : escolherMedico(m))} />
        <PlantonistaDialog base={pendentePlantao} medicos={medicos.filter(m => !ehPlantonista(m))} onClose={() => setPendentePlantao(null)}
          onConfirmar={(m, p) => { setPendentePlantao(null); escolherMedico({ ...m, plantao: p }) }} />
      </div>
    )
  }

  // 2. Fila do médico
  return (
    <div className="min-h-screen bg-[#F4F7F9] pb-16">
      {boasVindas && <BoasVindas nome={nomeReal(boasVindas)} detalhe={espReal(boasVindas)} selo={boasVindas.plantao ? "PLANTONISTA DE HOJE" : undefined}
          onFechar={() => setBoasVindas(null)} rodape="Abrindo sua fila… toque para continuar"
          mensagem={<>Tenha um ótimo trabalho no <b>HTO Caxias</b>.<br />É um prazer contar com você no atendimento de excelência aos nossos pacientes.</>} />}
      {cabecalho}
      <main className="max-w-[1500px] mx-auto px-4 lg:px-8 py-6 space-y-6">
        {/* Resumo */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {[
            { label: "Aguardando", valor: aguardandoReais.length, icon: Users, cor: "bg-orange-50 text-orange-600 border-orange-100" },
            { label: "Prioridades", valor: aguardandoReais.filter(c => ehPrioridade(c.priority)).length, icon: Zap, cor: "bg-rose-50 text-rose-600 border-rose-100" },
            { label: "Em atendimento", valor: emAtendimento.filter(c => !ehPacienteTeste(c.patient_name, c.cpf)).length, icon: Activity, cor: "bg-blue-50 text-blue-600 border-blue-100" },
            { label: "Finalizados", valor: finalizados.filter(c => !ehPacienteTeste(c.patient_name, c.cpf)).length, icon: CheckCircle2, cor: "bg-emerald-50 text-emerald-600 border-emerald-100" },
            { label: "Espera média", valor: esperaMedia === null ? "--" : duracao(esperaMedia), icon: Timer, cor: "bg-slate-100 text-slate-600 border-slate-200" },
          ].map(k => (
            <div key={k.label} className="bg-white rounded-2xl p-4 border border-slate-200/70 shadow-sm flex items-center gap-3">
              <span className={cn("h-11 w-11 rounded-xl border grid place-items-center shrink-0", k.cor)}><k.icon className="h-5 w-5" /></span>
              <div>
                <p className="text-2xl font-bold text-slate-800 tabular-nums leading-none">{k.valor}</p>
                <p className="text-xs font-semibold text-slate-500 mt-1">{k.label}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="grid xl:grid-cols-[minmax(0,1fr)_420px] gap-6 items-start">
          <div className="space-y-8">
        {/* Aguardando */}
        <section className="space-y-3">
          <div className="flex items-center gap-3">
            <TituloSecao texto="Aguardando chamada" cor="bg-orange-500" />
            <button onClick={carregarFila} title="Atualizar" className="ml-auto p-2 rounded-xl text-slate-400 hover:text-teal-600 hover:bg-white">
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
          {aguardando.length > 1 && aguardando.some(c => ehPrioridade(c.priority)) && aguardando.some(c => !ehPrioridade(c.priority)) && (
            <p className="text-xs font-semibold text-slate-500 bg-white border border-slate-200/70 rounded-xl px-4 py-2.5 inline-flex items-center gap-2">
              <Zap className="h-4 w-4 text-orange-500" />
              A fila alterna prioridade e normal. Agora é a vez de <b className="text-slate-700">{vezDe === "prioridade" ? "um paciente prioritário" : "um paciente normal"}</b>.
            </p>
          )}
          {aguardando.length === 0 ? (
            <div className="bg-white rounded-2xl py-16 text-center border border-slate-100 shadow-sm">
              <Users className="h-10 w-10 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-slate-500 mt-3">Nenhum paciente aguardando</p>
              <p className="text-xs text-slate-400 mt-1">Quando a recepção confirmar a chegada, o paciente aparece aqui.</p>
            </div>
          ) : (
            aguardando.map((c, i) => (
              <LinhaPaciente key={c.id} c={c} agora={agora} posicao={i + 1} destaque={i === 0 ? "proximo" : undefined} onDossie={() => setDossie(c)}>
                <BotaoAcao onClick={() => chamar(c)} disabled={ocupado === c.id} cor="teal" titulo="Chamar no painel">
                  {ocupado === c.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} Chamar paciente
                </BotaoAcao>
              </LinhaPaciente>
            ))
          )}
        </section>

          </div>
          <aside className="space-y-8 xl:sticky xl:top-4">
        {/* Em atendimento */}
        {(
          <section className="space-y-3">
            <TituloSecao texto="Chamados / em atendimento" cor="bg-blue-500" />
            {emAtendimento.length === 0 && (
              <div className="bg-white rounded-2xl border border-dashed border-slate-200 py-10 text-center">
                <Activity className="h-8 w-8 text-slate-300 mx-auto" />
                <p className="text-sm font-bold text-slate-500 mt-2">Nenhum paciente em atendimento</p>
                <p className="text-xs text-slate-400 mt-1 px-6">Quem você chamar no painel aparece aqui.</p>
              </div>
            )}
            {emAtendimento.map(c => (
              <LinhaPaciente key={c.id} c={c} agora={agora} compacto destaque="azul" onDossie={() => setDossie(c)}>
                <BotaoAcao onClick={() => chamar(c)} disabled={ocupado === c.id} cor="teal-claro" titulo="Chamar de novo no painel">
                  {ocupado === c.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Volume2 className="h-4 w-4" />} Rechamar
                </BotaoAcao>
                <BotaoAcao onClick={() => atendido(c)} disabled={ocupado === c.id} cor="verde" titulo="Paciente atendido">
                  <CheckCircle2 className="h-4 w-4" /> Atendido
                </BotaoAcao>
                <BotaoAcao onClick={() => faltou(c)} disabled={ocupado === c.id} cor="vermelho" titulo="Foi chamado e não compareceu">
                  <UserMinus className="h-4 w-4" /> Faltou
                </BotaoAcao>
              </LinhaPaciente>
            ))}
          </section>
        )}

        {/* Finalizados */}
        {(
          <section className="space-y-3">
            <button onClick={() => finalizados.length > 0 && setVerFinalizados(v => !v)} className="w-full flex items-center gap-3 text-left">
              <TituloSecao texto={`Finalizados hoje (${finalizados.length})`} cor="bg-emerald-500" />
              {finalizados.length === 0 ? null : verFinalizados ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
            </button>
            {finalizados.length === 0 && <p className="text-xs text-slate-400 bg-white rounded-2xl border border-dashed border-slate-200 py-6 text-center">Nenhum atendimento finalizado hoje.</p>}
            {verFinalizados && finalizados.map(c => (
              <LinhaPaciente key={c.id} c={c} agora={agora} compacto apagado onDossie={() => setDossie(c)}>
                <span className={cn(
                  "px-3 py-1.5 rounded-full text-xs font-bold border",
                  c.status === "Falta" ? "bg-rose-50 text-rose-600 border-rose-100" : "bg-emerald-50 text-emerald-600 border-emerald-100",
                )}>
                  {c.status === "Falta" ? "Faltou" : c.status}
                </span>
                <BotaoAcao onClick={() => voltarParaFila(c)} disabled={ocupado === c.id} cor="cinza" titulo="Voltar para a fila">
                  <RotateCcw className="h-4 w-4" />
                </BotaoAcao>
              </LinhaPaciente>
            ))}
          </section>
        )}
          </aside>
        </div>
      </main>
      <DossieLateral consulta={dossie} onClose={() => setDossie(null)} supabase={supabase} />
    </div>
  )
}

// ---------- Componentes ----------

function TituloSecao({ texto, cor }: { texto: string; cor: string }) {
  return (
    <div className="flex items-center gap-3 flex-1">
      <span className={cn("h-2 w-2 rounded-full", cor)} />
      <h3 className="text-sm font-bold text-slate-600">{texto}</h3>
      <div className="h-px flex-1 bg-slate-200" />
    </div>
  )
}

function LinhaPaciente({
  c, posicao, destaque, apagado, agora, onDossie, compacto, children,
}: {
  c: Consulta
  posicao?: number
  destaque?: "proximo" | "azul"
  apagado?: boolean
  agora: Date
  onDossie: () => void
  compacto?: boolean
  children: React.ReactNode
}) {
  const prio = ehPrioridade(c.priority)
  const anos = idade(c.birth_date)
  const retorno = c.tipo_consulta === "Retorno"
  const emAtend = c.status === "Em Atendimento"
  const espera = c.status === "Presente" ? minutosDesde(c.arrival_time, agora) : null
  const noConsultorio = emAtend ? minutosDesde(c.called_at, agora) : null
  return (
    <div className={cn(
      "bg-white rounded-2xl border shadow-sm p-4 md:p-5 flex flex-col gap-4", !compacto && "md:flex-row md:items-center",
      destaque === "proximo" ? "border-teal-300 ring-4 ring-teal-100" : destaque === "azul" ? "border-blue-300 ring-4 ring-blue-50" : "border-slate-200/70",
      prio && !apagado && !emAtend && "border-l-4 border-l-orange-400",
      apagado && "opacity-60",
    )}>
      <div className="flex items-center gap-4 flex-1 min-w-0">
        {posicao !== undefined && (
          <div className={cn("h-11 w-11 rounded-xl grid place-items-center font-bold text-sm shrink-0", destaque === "proximo" ? "bg-teal-500 text-white" : "bg-slate-100 text-slate-500")}>
            {posicao}º
          </div>
        )}
        <div className="min-w-0">
          <p className="font-bold text-slate-800 uppercase truncate">{c.patient_name}</p>
          <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
            <span className={cn("px-2.5 py-0.5 rounded-full text-[11px] font-bold border", retorno ? "bg-purple-50 text-purple-700 border-purple-200" : "bg-sky-50 text-sky-700 border-sky-200")}>
              {c.tipo_consulta || "Primeira consulta"}
            </span>
            <span className={cn("px-2.5 py-0.5 rounded-full text-[11px] font-bold border inline-flex items-center gap-1", prio ? "bg-orange-50 text-orange-700 border-orange-200" : "bg-slate-50 text-slate-500 border-slate-200")}>
              {prio && <Zap className="h-3 w-3" />}{prio ? c.priority : "Normal"}
            </span>
            {c.encaixe && <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold border bg-rose-50 text-rose-700 border-rose-200">Encaixe</span>}
            {espera !== null && (
              <span className={cn("px-2.5 py-0.5 rounded-full text-[11px] font-bold border inline-flex items-center gap-1 tabular-nums", corEspera(espera))}>
                <Clock className="h-3 w-3" /> esperando {duracao(espera)}
              </span>
            )}
            {noConsultorio !== null && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold border inline-flex items-center gap-1 tabular-nums bg-blue-50 text-blue-700 border-blue-200">
                <Timer className="h-3 w-3" /> em atendimento há {duracao(noConsultorio)}
              </span>
            )}
          </div>
          <p className="text-xs font-medium text-slate-400 mt-1.5">
            Chegou às {hora(c.arrival_time)}{anos !== null ? ` · ${anos} anos` : ""}
            {c.called_at ? ` · chamado às ${hora(c.called_at)}${(c.call_count || 0) > 1 ? ` (${c.call_count}x)` : ""}` : ""}
          </p>
        </div>
      </div>
      <div className={cn("flex flex-wrap items-center gap-2", !compacto && "md:justify-end")}>
        <BotaoAcao onClick={onDossie} cor="cinza" titulo="Ver histórico do paciente">
          <FolderOpen className="h-4 w-4" /> Histórico
        </BotaoAcao>
        {children}
      </div>
    </div>
  )
}

// Histórico do paciente (consultas e exames anteriores), sem sair da fila
function DossieLateral({ consulta, onClose, supabase }: { consulta: Consulta | null; onClose: () => void; supabase: any }) {
  const [consultas, setConsultas] = useState<any[]>([])
  const [exames, setExames] = useState<any[]>([])
  const [carregando, setCarregando] = useState(false)

  useEffect(() => {
    if (!consulta) return
    let vivo = true
    ;(async () => {
      setCarregando(true)
      const cpf = consulta.cpf || ""
      let qc = supabase.from("consultations").select("*").order("date", { ascending: false }).limit(30)
      qc = cpf ? qc.eq("cpf", cpf) : qc.eq("patient_name", consulta.patient_name)
      let qe = supabase.from("exam_appointments").select("*").order("exam_date", { ascending: false }).limit(30)
      qe = cpf ? qe.eq("cpf", cpf) : qe.eq("patient_name", consulta.patient_name)
      const [c, e] = await Promise.all([qc, qe])
      if (!vivo) return
      setConsultas((c.data || []).filter((x: any) => x.id !== consulta.id))
      setExames(e.data || [])
      setCarregando(false)
    })()
    return () => { vivo = false }
  }, [consulta, supabase])

  const data = (d?: string) => { try { return d ? format(parseISO(d), "dd/MM/yyyy") : "--" } catch { return d || "--" } }

  return (
    <Sheet open={!!consulta} onOpenChange={o => !o && onClose()}>
      <SheetContent side="right" className="w-[460px] sm:max-w-[520px] p-0 bg-slate-50 flex flex-col overflow-hidden">
        <SheetHeader className="px-6 py-5 bg-white border-b border-slate-100 space-y-1">
          <SheetTitle className="text-lg font-bold uppercase text-slate-800 leading-tight">{consulta?.patient_name}</SheetTitle>
          <SheetDescription className="text-xs font-medium text-slate-400">Consultas e exames anteriores deste paciente</SheetDescription>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {carregando ? (
            <div className="py-16 flex justify-center"><Loader2 className="h-7 w-7 animate-spin text-teal-500" /></div>
          ) : (
            <>
              <section className="space-y-2">
                <h3 className="text-sm font-bold text-slate-700 flex items-center gap-2"><Calendar className="h-4 w-4 text-teal-500" /> Consultas anteriores ({consultas.length})</h3>
                {consultas.length === 0 ? <p className="text-sm text-slate-400 bg-white rounded-xl border border-slate-200/70 p-4">Nenhuma outra consulta registrada.</p> : consultas.map(x => (
                  <div key={x.id} className="bg-white rounded-xl border border-slate-200/70 p-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-800 tabular-nums">{data(x.date)}</p>
                      <p className="text-xs text-slate-400 font-medium truncate">{x.tipo_consulta || "Primeira consulta"}{x.doctor_name ? ` · ${x.doctor_name}` : ""}</p>
                    </div>
                    <span className="shrink-0 px-2.5 py-0.5 rounded-full border text-[11px] font-bold bg-slate-50 text-slate-600 border-slate-200">{x.status}</span>
                  </div>
                ))}
              </section>
              <section className="space-y-2">
                <h3 className="text-sm font-bold text-slate-700 flex items-center gap-2"><FlaskConical className="h-4 w-4 text-amber-500" /> Exames ({exames.length})</h3>
                {exames.length === 0 ? <p className="text-sm text-slate-400 bg-white rounded-xl border border-slate-200/70 p-4">Nenhum exame registrado.</p> : exames.map(x => (
                  <div key={x.id} className="bg-white rounded-xl border border-slate-200/70 p-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-800 uppercase truncate">{x.procedure_name}</p>
                      <p className="text-xs text-slate-400 font-medium tabular-nums">{data(x.exam_date)}{x.result_delivered ? " · resultado entregue" : ""}</p>
                    </div>
                    <span className="shrink-0 px-2.5 py-0.5 rounded-full border text-[11px] font-bold bg-slate-50 text-slate-600 border-slate-200 capitalize">{x.status}</span>
                  </div>
                ))}
              </section>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}

const CORES_BOTAO = {
  teal: "bg-teal-500 hover:bg-teal-600 text-white border-teal-500",
  "teal-claro": "bg-teal-50 hover:bg-teal-500 hover:text-white text-teal-600 border-teal-100",
  verde: "bg-emerald-500 hover:bg-emerald-600 text-white border-emerald-500",
  vermelho: "bg-rose-50 hover:bg-rose-500 hover:text-white text-rose-600 border-rose-100",
  cinza: "bg-slate-100 hover:bg-slate-200 text-slate-500 border-slate-200",
}

function BotaoAcao({
  onClick, disabled, cor, titulo, children,
}: {
  onClick: () => void
  disabled?: boolean
  cor: keyof typeof CORES_BOTAO
  titulo: string
  children: React.ReactNode
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={titulo}
      className={cn(
        "h-11 px-4 rounded-xl border text-sm font-bold flex items-center gap-2 transition-all shadow-sm disabled:opacity-60",
        CORES_BOTAO[cor],
      )}
    >
      {children}
    </button>
  )
}
