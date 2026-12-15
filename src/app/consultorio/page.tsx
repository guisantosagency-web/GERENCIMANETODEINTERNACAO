"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { createBrowserClient } from "@supabase/ssr"
import { format, differenceInYears, parseISO } from "date-fns"
import { ptBR } from "date-fns/locale"
import {
  Stethoscope, Loader2, LogOut, Play, Volume2, UserMinus, CheckCircle2,
  RotateCcw, Users, UserRound, RefreshCw, ChevronDown, ChevronUp, ArrowLeftRight,
} from "lucide-react"
import { consultorioDoUsuario, ehPrioridade, ordenarFila } from "@/lib/consultorio"
import { cn } from "@/lib/utils"

import { avisar, confirmar } from "@/lib/feedback"
// ============================================================
// CONSULTÓRIO — tela do médico (contas consultorio01, 02, 03...).
// O consultório vem da conta; o médico só escolhe quem é ele.
// Mostra os pacientes dele que a recepção confirmou a chegada hoje,
// na ordem de chamada (alterna prioridade e normal).
// ============================================================

type Medico = { id: string; name: string; specialty?: string }

type Consulta = {
  id: string
  patient_name: string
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

function hora(iso: string | null) {
  return iso ? format(new Date(iso), "HH:mm") : "--:--"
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
    const t = setInterval(() => setAgora(new Date()), 30000)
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
        chamado_por: medico.name,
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
    <header className="bg-white border-b border-slate-100 shadow-sm">
      <div className="max-w-6xl mx-auto px-4 lg:px-8 h-20 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <div className="p-3 bg-teal-50 text-teal-600 rounded-xl border border-teal-100 shrink-0">
            <Stethoscope className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg font-black text-slate-800 uppercase tracking-tight">{consultorio}</h1>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider truncate">
              {medico ? `${medico.name}${medico.specialty ? ` · ${medico.specialty}` : ""}` : "Selecione o profissional"}
              {" · "}{format(agora, "EEEE, dd/MM · HH:mm", { locale: ptBR })}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {medico && (
            <button
              onClick={() => escolherMedico(null)}
              className="h-10 px-4 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-[10px] font-bold uppercase tracking-wider flex items-center gap-2"
            >
              <ArrowLeftRight className="h-4 w-4" /> <span className="hidden sm:inline">Trocar profissional</span>
            </button>
          )}
          <button
            onClick={sair}
            className="h-10 px-4 rounded-xl border border-slate-200 text-slate-600 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-100 text-[10px] font-bold uppercase tracking-wider flex items-center gap-2"
          >
            <LogOut className="h-4 w-4" /> <span className="hidden sm:inline">Sair</span>
          </button>
        </div>
      </div>
    </header>
  )

  // 1. Seleção do profissional
  if (!medico) {
    return (
      <div className="min-h-screen bg-[#F4F7F9]">
        {cabecalho}
        <main className="max-w-3xl mx-auto px-4 py-10">
          <div className="text-center mb-8">
            <h2 className="text-2xl font-black text-slate-800 tracking-tight">Qual profissional está acessando esta conta?</h2>
            <p className="text-sm text-slate-500 mt-2">Os pacientes confirmados pela recepção para você aparecem em seguida.</p>
          </div>
          {medicos.length === 0 ? (
            <p className="text-center text-sm text-slate-400">Nenhum médico cadastrado.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {medicos.map(m => (
                <button
                  key={m.id}
                  onClick={() => escolherMedico(m)}
                  className="flex items-center gap-4 p-5 bg-white rounded-2xl border border-slate-100 shadow-sm hover:border-teal-300 hover:shadow-md transition-all text-left"
                >
                  <div className="h-12 w-12 rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center shrink-0">
                    <UserRound className="h-6 w-6" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-black text-slate-800 uppercase tracking-tight truncate">{m.name}</p>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{m.specialty || "Clínica geral"}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </main>
      </div>
    )
  }

  // 2. Fila do médico
  return (
    <div className="min-h-screen bg-[#F4F7F9] pb-16">
      {cabecalho}
      <main className="max-w-6xl mx-auto px-4 lg:px-8 py-8 space-y-8">
        {/* Resumo */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { label: "Aguardando", valor: aguardando.length, cor: "text-orange-600" },
            { label: "Prioridades", valor: aguardando.filter(c => ehPrioridade(c.priority)).length, cor: "text-rose-600" },
            { label: "Em atendimento", valor: emAtendimento.length, cor: "text-blue-600" },
            { label: "Finalizados", valor: finalizados.length, cor: "text-emerald-600" },
          ].map(k => (
            <div key={k.label} className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
              <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">{k.label}</p>
              <p className={cn("text-3xl font-black mt-1", k.cor)}>{k.valor}</p>
            </div>
          ))}
        </div>

        {/* Em atendimento */}
        {emAtendimento.length > 0 && (
          <section className="space-y-3">
            <TituloSecao texto="Chamados / em atendimento" cor="bg-blue-500" />
            {emAtendimento.map(c => (
              <LinhaPaciente key={c.id} c={c} destaque="azul">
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

        {/* Aguardando */}
        <section className="space-y-3">
          <div className="flex items-center gap-3">
            <TituloSecao texto="Aguardando chamada" cor="bg-orange-500" />
            <button onClick={carregarFila} title="Atualizar" className="ml-auto p-2 rounded-xl text-slate-400 hover:text-teal-600 hover:bg-white">
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
          {aguardando.length === 0 ? (
            <div className="bg-white rounded-2xl py-16 text-center border border-slate-100 shadow-sm">
              <Users className="h-10 w-10 text-slate-300 mx-auto" />
              <p className="text-xs font-bold uppercase tracking-widest text-slate-400 mt-3">Nenhum paciente aguardando</p>
              <p className="text-xs text-slate-400 mt-1">Quando a recepção confirmar a chegada, o paciente aparece aqui.</p>
            </div>
          ) : (
            aguardando.map((c, i) => (
              <LinhaPaciente key={c.id} c={c} posicao={i + 1} destaque={i === 0 ? "proximo" : undefined}>
                <BotaoAcao onClick={() => chamar(c)} disabled={ocupado === c.id} cor="teal" titulo="Chamar no painel">
                  {ocupado === c.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} Chamar paciente
                </BotaoAcao>
              </LinhaPaciente>
            ))
          )}
        </section>

        {/* Finalizados */}
        {finalizados.length > 0 && (
          <section className="space-y-3">
            <button onClick={() => setVerFinalizados(v => !v)} className="w-full flex items-center gap-3 text-left">
              <TituloSecao texto={`Finalizados hoje (${finalizados.length})`} cor="bg-emerald-500" />
              {verFinalizados ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
            </button>
            {verFinalizados && finalizados.map(c => (
              <LinhaPaciente key={c.id} c={c} apagado>
                <span className={cn(
                  "px-3 py-1.5 rounded-lg text-[9px] font-bold uppercase tracking-widest border",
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
      </main>
    </div>
  )
}

// ---------- Componentes ----------

function TituloSecao({ texto, cor }: { texto: string; cor: string }) {
  return (
    <div className="flex items-center gap-3 flex-1">
      <span className={cn("h-2 w-2 rounded-full", cor)} />
      <h3 className="text-xs font-black text-slate-600 tracking-[0.2em] uppercase">{texto}</h3>
      <div className="h-px flex-1 bg-slate-200" />
    </div>
  )
}

function LinhaPaciente({
  c, posicao, destaque, apagado, children,
}: {
  c: Consulta
  posicao?: number
  destaque?: "proximo" | "azul"
  apagado?: boolean
  children: React.ReactNode
}) {
  const prio = ehPrioridade(c.priority)
  const anos = idade(c.birth_date)
  const retorno = c.tipo_consulta === "Retorno"
  return (
    <div className={cn(
      "bg-white rounded-2xl border shadow-sm p-4 md:p-5 flex flex-col md:flex-row md:items-center gap-4",
      destaque === "proximo" ? "border-teal-300 ring-2 ring-teal-100" : destaque === "azul" ? "border-blue-200" : "border-slate-100",
      apagado && "opacity-60",
    )}>
      <div className="flex items-center gap-4 flex-1 min-w-0">
        {posicao !== undefined && (
          <div className={cn(
            "h-10 w-10 rounded-xl flex items-center justify-center font-black text-sm shrink-0",
            destaque === "proximo" ? "bg-teal-500 text-white" : "bg-slate-100 text-slate-500",
          )}>
            {posicao}º
          </div>
        )}
        <div className="min-w-0">
          <p className="font-black text-slate-800 uppercase tracking-tight truncate">{c.patient_name}</p>
          <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
            <span className={cn(
              "px-2 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-wider border",
              retorno ? "bg-purple-50 text-purple-600 border-purple-100" : "bg-sky-50 text-sky-600 border-sky-100",
            )}>
              {c.tipo_consulta || "Primeira Consulta"}
            </span>
            <span className={cn(
              "px-2 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-wider border",
              prio ? "bg-orange-50 text-orange-600 border-orange-100" : "bg-slate-50 text-slate-500 border-slate-200",
            )}>
              {prio ? `⚡ ${c.priority}` : "Normal"}
            </span>
            {c.encaixe && (
              <span className="px-2 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-wider border bg-rose-50 text-rose-600 border-rose-200">
                Encaixe
              </span>
            )}
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider ml-1">
              Chegou {hora(c.arrival_time)}{anos !== null ? ` · ${anos} anos` : ""}
              {c.called_at ? ` · Chamado ${hora(c.called_at)}${(c.call_count || 0) > 1 ? ` (${c.call_count}x)` : ""}` : ""}
            </span>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 md:justify-end">{children}</div>
    </div>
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
        "h-10 px-4 rounded-xl border text-[10px] font-bold uppercase tracking-widest flex items-center gap-2 transition-all shadow-sm disabled:opacity-60",
        CORES_BOTAO[cor],
      )}
    >
      {children}
    </button>
  )
}
