"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { createBrowserClient } from "@supabase/ssr"
import { format, differenceInYears, differenceInMinutes, parseISO } from "date-fns"
import { ptBR } from "date-fns/locale"
import {
  Loader2, LogOut, Play, Volume2, UserMinus, CheckCircle2, RotateCcw, UserRound, ChevronDown, ChevronUp, ArrowLeftRight, Clock, Zap, Timer, FolderOpen,
} from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { BoasVindas } from "@/components/boas-vindas"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { consultorioDoUsuario, ehPrioridade, ordenarFila } from "@/lib/consultorio"
import { cn } from "@/lib/utils"
import { ehPacienteTeste } from "@/lib/paciente-teste"
import { Bloco, Grade, ICONES, Selo } from "@/components/pagina"
import { FaixaStatus, rolarPara } from "@/components/central-dashboards/painel-internacoes"
import { BotaoOcupado, Listagem, SeloStatus, useDestaque } from "@/components/listagem"
import { Skeleton } from "@/components/ui/skeleton"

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
  if (min === null) return "bg-muted text-muted-foreground"
  if (min >= 40) return "bg-red-50 text-red-800 border-red-200"
  if (min >= 20) return "bg-amber-50 text-amber-800 border-amber-200"
  return "bg-emerald-50 text-emerald-800 border-emerald-200"
}

function hora(iso: string | null) {
  return iso ? format(new Date(iso), "HH:mm") : "--:--"
}

function SeletorMedico({ medicos, onEscolher, erro, onTentarNovamente }: { medicos: Medico[]; onEscolher: (m: Medico) => void; erro: boolean; onTentarNovamente: () => void }) {
  const [busca, setBusca] = useState("")
  const sem = (t: string) => (t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  const lista = medicos.filter(m => sem(`${m.name} ${m.specialty || ""}`).includes(sem(busca)))
  return (
    <main className="mx-auto w-full max-w-[1500px] p-4 lg:p-6">
     <Grade>
      <Bloco largura={4} className="md:col-span-12 xl:sticky xl:top-4">
        <section className="rounded-3xl bg-primary text-primary-foreground p-6">
          <Selo icon={ICONES.medico} className="h-12 w-12 rounded-2xl bg-white text-primary" />
          <h2 className="mt-4 text-2xl font-semibold leading-tight">Qual profissional está acessando esta conta?</h2>
          <p className="mt-2 text-sm text-white/85">Os pacientes confirmados pela recepção para você aparecem em seguida.</p>
          <p className="mt-6 text-5xl font-semibold tabular-nums leading-none">{medicos.length}</p>
          <p className="text-sm text-white/85">profissionais</p>
        </section>
      </Bloco>
      <Bloco largura={8}>
        <section className="rounded-3xl bg-card border border-border/60 p-3">
          <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar por nome ou especialidade…" aria-label="Buscar profissional" autoFocus
            className="h-11 w-full rounded-full border border-transparent bg-muted px-5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" />
        </section>
      <Listagem
        rotulo="Profissionais"
        tituloNome="Profissional"
        ordenarPorNome
        itens={lista}
        chave={m => m.id}
        nome={m => m.name}
        colunas={[{ id: "esp", titulo: "Especialidade", valor: m => m.specialty || "Clínica geral", celula: m => m.specialty || "Clínica geral" }]}
        status={m => (ehPlantonista(m) ? { rotulo: "Plantão: informar médico", tom: "atencao" } : null)}
        onAbrir={onEscolher}
        porPagina={20}
        chaveFiltro={busca}
        erro={erro}
        onTentarNovamente={onTentarNovamente}
        vazio={{
          titulo: medicos.length === 0 ? "Nenhum médico cadastrado" : "Nenhum profissional encontrado",
          icon: ICONES.medico,
          filtros: busca.trim() ? [`Busca: ${busca}`] : [],
          acao: busca ? { rotulo: "Limpar busca", onClick: () => setBusca("") } : undefined,
        }}
      />
      </Bloco>
     </Grade>
    </main>
  )
}

function PlantonistaDialog({ base, medicos, onClose, onConfirmar }: { base: Medico | null; medicos: Medico[]; onClose: () => void; onConfirmar: (m: Medico, p: Plantao) => void }) {
  const [busca, setBusca] = useState("")
  const [outro, setOutro] = useState(false)
  const [nome, setNome] = useState("")
  const [esp, setEsp] = useState("")
  const [tentou, setTentou] = useState(false)
  useEffect(() => { if (base) { setBusca(""); setOutro(false); setNome(""); setEsp(""); setTentou(false) } }, [base])
  const sem = (t: string) => (t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  const lista = medicos.filter(m => sem(`${m.name} ${m.specialty || ""}`).includes(sem(busca)))
  const campo = "h-10 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
  return (
    <Dialog open={!!base} onOpenChange={o => !o && onClose()}>
      <DialogContent className="w-[95vw] sm:max-w-[1040px] max-h-[calc(100vh-2rem)] overflow-y-auto p-0 gap-0 rounded-xl bg-card">
        <div className="px-4 sm:px-5 py-4 pr-12 border-b">
          <DialogTitle className="text-base font-semibold text-foreground">Quem é o plantonista de hoje?</DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground mt-1">Informe o médico e a especialidade para ficar registrado quem está atendendo no plantão.</DialogDescription>
        </div>
        <div className="p-4 sm:p-5 space-y-4">
          {!outro ? (
            <>
              <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar na lista de médicos…" autoFocus className={campo} />
              <Listagem
                rotulo="Médicos para o plantão"
                tituloNome="Médico"
                itens={lista}
                chave={m => m.id}
                nome={m => m.name}
                colunas={[{ id: "esp", titulo: "Especialidade", celula: m => m.specialty || "Clínica geral" }]}
                onAbrir={m => base && onConfirmar(base, { nome: m.name, especialidade: m.specialty || "" })}
                porPagina={8}
                chaveFiltro={busca}
                alturaMaxima="44vh"
                vazio={{ titulo: "Ninguém encontrado na lista", filtros: busca.trim() ? [`Busca: ${busca}`] : [], acao: busca ? { rotulo: "Limpar busca", onClick: () => setBusca("") } : undefined }}
              />
              <button onClick={() => setOutro(true)} className="w-full min-h-11 px-3 py-2 rounded-lg border border-amber-600 bg-amber-50 text-amber-900 text-sm font-semibold hover:bg-amber-100 transition-colors flex items-center justify-center gap-2 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
                <UserRound aria-hidden className="h-4 w-4 shrink-0" />
                O plantonista não está na lista? Clique aqui e informe nome e especialidade
                <ArrowLeftRight className="h-4 w-4 shrink-0" />
              </button>
            </>
          ) : (
            <>
              <form noValidate className="space-y-4" onSubmit={e => {
                e.preventDefault()
                setTentou(true)
                if (base && nome.trim() && esp.trim()) onConfirmar(base, { nome: nome.trim(), especialidade: esp.trim() })
              }}>
                <label className="block"><span className="text-sm font-medium text-foreground">Nome do médico *</span>
                  <input value={nome} onChange={e => setNome(e.target.value.toUpperCase())} placeholder="Ex.: DR JOÃO SILVA" autoFocus required aria-invalid={tentou && !nome.trim()} className={cn(campo, "mt-1", tentou && !nome.trim() && "border-destructive")} />
                  {tentou && !nome.trim() && <span role="alert" className="mt-1 block text-xs font-medium text-destructive">Informe o nome do médico.</span>}</label>
                <label className="block"><span className="text-sm font-medium text-foreground">Especialidade *</span>
                  <input value={esp} onChange={e => setEsp(e.target.value.toUpperCase())} placeholder="Ex.: ORTOPEDIA E TRAUMATOLOGIA" required aria-invalid={tentou && !esp.trim()} className={cn(campo, "mt-1", tentou && !esp.trim() && "border-destructive")} />
                  {tentou && !esp.trim() && <span role="alert" className="mt-1 block text-xs font-medium text-destructive">Informe a especialidade.</span>}</label>
                <div className="flex flex-wrap gap-3 pt-1">
                  <button type="button" onClick={() => setOutro(false)} className="h-10 px-4 rounded-lg border border-input text-sm font-medium text-foreground hover:bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">Voltar à lista</button>
                  <button type="submit" className="flex-1 h-10 px-3 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:bg-brand-strong outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">Confirmar plantonista</button>
                </div>
              </form>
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
  const [erroMedicos, setErroMedicos] = useState(false)
  const [filaCarregada, setFilaCarregada] = useState(false)
  const [erroFila, setErroFila] = useState(false)
  const [atualizando, setAtualizando] = useState(false)
  const [destaque, destacar] = useDestaque()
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
  const carregarMedicos = useCallback(() => {
    supabase.from("doctors").select("id, name, specialty").order("name").then(({ data, error }) => {
      setMedicos(data || [])
      setErroMedicos(!!error)
      setCarregando(false)
    })
  }, [supabase])

  useEffect(() => {
    if (consultorio) carregarMedicos()
  }, [consultorio, carregarMedicos])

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
      setErroFila(true)
      setFilaCarregada(true)
      return
    }
    setErroFila(false)
    setFilaCarregada(true)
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
    setFilaCarregada(false)
    setErroFila(false)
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
  // `ocupado` guarda "acao:id": o giro aparece no botão certo e os demais ficam travados
  async function chamar(c: Consulta) {
    if (!consultorio || !medico || ocupado) return
    setOcupado(`chamar:${c.id}`)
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
        avisar("Não foi possível enviar a chamada para o painel.", "erro")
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
        avisar("A chamada foi para o painel, mas não foi possível atualizar o paciente.", "erro")
      }
      await carregarFila()
      if (!error) {
        destacar(c.id)
        avisar(`${c.patient_name} foi chamado(a) no painel.`, "sucesso")
      }
    } finally {
      setOcupado(null)
    }
  }

  async function mudarStatus(c: Consulta, acao: string, campos: Record<string, unknown>, sucesso: string, pergunta?: string) {
    if (ocupado) return
    if (pergunta && !(await confirmar({ mensagem: pergunta, confirmarTexto: "Registrar falta", perigo: true }))) return
    setOcupado(`${acao}:${c.id}`)
    try {
      const { error } = await supabase
        .from("consultations")
        .update({ ...campos, updated_at: new Date().toISOString() })
        .eq("id", c.id)
      if (error) {
        console.error(error)
        avisar("Não foi possível atualizar o paciente.", "erro")
      }
      await carregarFila()
      if (!error) {
        destacar(c.id)
        avisar(sucesso, "sucesso")
      }
    } finally {
      setOcupado(null)
    }
  }

  const faltou = (c: Consulta) =>
    mudarStatus(c, "faltou", { status: "Falta", destination: "Falta" }, "Falta registrada.", `Confirmar que ${c.patient_name} foi chamado(a) e não compareceu?`)
  const atendido = (c: Consulta) => mudarStatus(c, "atendido", { status: "Atendido" }, "Atendimento finalizado.")
  const voltarParaFila = (c: Consulta) => mudarStatus(c, "voltar", { status: "Presente", destination: null }, "Paciente voltou para a fila.")

  const atualizarFila = async () => {
    setAtualizando(true)
    try {
      await carregarFila()
    } finally {
      setAtualizando(false)
    }
  }

  // ---------- Telas ----------
  if (!consultorio || carregando) {
    return (
      <div role="status" className="min-h-screen bg-background p-4 lg:p-6">
        <span className="sr-only">Carregando o consultório...</span>
        <div aria-hidden className="mx-auto max-w-[1500px] space-y-4">
          <Skeleton className="h-16 w-full rounded-3xl" />
          <div className="grid gap-4 md:grid-cols-[5fr_7fr]">
            <Skeleton className="h-56 rounded-3xl" />
            <Skeleton className="h-56 rounded-3xl" />
          </div>
          <Skeleton className="h-80 w-full rounded-3xl" />
        </div>
      </div>
    )
  }

  const botaoTopo = "h-11 px-4 rounded-full border border-input bg-card text-sm font-medium text-foreground hover:bg-muted flex items-center gap-2 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
  const cabecalho = (
    <header>
      <div className="max-w-[1500px] mx-auto px-4 lg:px-6 pt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex items-center gap-4 min-w-0">
          <div className="flex items-center gap-3 shrink-0">
            <Selo icon={ICONES.consulta} className="bg-primary text-primary-foreground" />
            <div className="leading-tight">
              <p className="text-xs text-muted-foreground">HTO Caxias</p>
              <h1 className="text-3xl tracking-tight font-semibold text-foreground">{consultorio}</h1>
            </div>
          </div>
          {medico && (
            <>
              <div className="hidden md:flex items-center gap-3 min-w-0 rounded-full bg-card border border-border/60 p-1.5 pr-5">
                <div className="h-10 w-10 rounded-full bg-muted text-secondary-foreground grid place-items-center shrink-0"><UserRound className="h-5 w-5" /></div>
                <div className="min-w-0 leading-tight">
                  {medico.plantao && <span className="inline-block mb-0.5 px-1.5 py-px rounded bg-amber-100 text-amber-800 text-xs font-medium">Plantonista</span>}
                  <p className="text-sm font-semibold text-foreground truncate">{nomeReal(medico)}</p>
                  <p className="text-xs text-muted-foreground truncate">{espReal(medico) || "Clínica geral"}</p>
                </div>
              </div>
            </>
          )}
          {!medico && <p className="hidden md:block text-sm text-muted-foreground">Selecione o profissional</p>}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden md:flex items-center gap-2 mr-2 rounded-full bg-card border border-border/60 px-4 py-1">
            <Clock className="h-4 w-4 text-muted-foreground" />
            <div className="leading-tight text-right">
              <p className="text-xl font-semibold tabular-nums text-foreground">{format(agora, "HH:mm")}</p>
              <p className="text-xs text-muted-foreground capitalize">{format(agora, "EEEE, dd 'de' MMMM", { locale: ptBR })}</p>
            </div>
          </div>
          {medico && (
            <button onClick={() => escolherMedico(null)} aria-label="Trocar profissional" className={botaoTopo}>
              <ArrowLeftRight className="h-4 w-4" /> <span className="hidden sm:inline">Trocar profissional</span>
            </button>
          )}
          <button onClick={sair} aria-label="Sair" className={botaoTopo}>
            <LogOut className="h-4 w-4" /> <span className="hidden sm:inline">Sair</span>
          </button>
        </div>
        {medico && (
          <p className="md:hidden w-full text-sm font-semibold text-foreground">
            {nomeReal(medico)}{medico.plantao ? " (plantonista)" : ""}
          </p>
        )}
      </div>
    </header>
  )

  // 1. Seleção do profissional
  if (!medico) {
    return (
      <div className="min-h-screen bg-background">
        {boasVindas && <BoasVindas nome={nomeReal(boasVindas)} detalhe={espReal(boasVindas)} selo={boasVindas.plantao ? "PLANTONISTA DE HOJE" : undefined}
          onFechar={() => setBoasVindas(null)} rodape="Abrindo sua fila… toque para continuar"
          mensagem={<>Tenha um ótimo trabalho no <b>HTO Caxias</b>.<br />É um prazer contar com você no atendimento de excelência aos nossos pacientes.</>} />}
        {cabecalho}
        <SeletorMedico medicos={medicos} erro={erroMedicos} onTentarNovamente={carregarMedicos} onEscolher={(m: Medico) => (ehPlantonista(m) ? setPendentePlantao(m) : escolherMedico(m))} />
        <PlantonistaDialog base={pendentePlantao} medicos={medicos.filter(m => !ehPlantonista(m))} onClose={() => setPendentePlantao(null)}
          onConfirmar={(m, p) => { setPendentePlantao(null); escolherMedico({ ...m, plantao: p }) }} />
      </div>
    )
  }

  // 2. Fila do médico
  return (
    <div className="min-h-screen bg-background pb-10">
      {boasVindas && <BoasVindas nome={nomeReal(boasVindas)} detalhe={espReal(boasVindas)} selo={boasVindas.plantao ? "PLANTONISTA DE HOJE" : undefined}
          onFechar={() => setBoasVindas(null)} rodape="Abrindo sua fila… toque para continuar"
          mensagem={<>Tenha um ótimo trabalho no <b>HTO Caxias</b>.<br />É um prazer contar com você no atendimento de excelência aos nossos pacientes.</>} />}
      {cabecalho}
      <main className="max-w-[1500px] mx-auto p-4 lg:p-6 space-y-4">
        <Grade className="items-stretch">
          {aguardando[0] && (
            <Bloco largura={5}>
              <section aria-label="Próximo paciente" className="h-full rounded-3xl bg-primary text-primary-foreground p-6 flex flex-col gap-3">
                <p className="flex items-center gap-2 text-sm font-medium text-white/85"><ICONES.chamar aria-hidden className="h-4 w-4" /> Próximo da fila</p>
                <p className="text-3xl font-semibold break-words leading-tight">{aguardando[0].patient_name}</p>
                <p className="text-sm text-white/85">
                  {aguardando[0].tipo_consulta || "Primeira consulta"} · {ehPrioridade(aguardando[0].priority) ? aguardando[0].priority : "Normal"} · chegou às {hora(aguardando[0].arrival_time)}
                </p>
                <button onClick={() => chamar(aguardando[0])} disabled={!!ocupado} aria-busy={ocupado === `chamar:${aguardando[0].id}`}
                  className="mt-auto w-full h-14 rounded-full bg-white text-primary text-base font-semibold inline-flex items-center justify-between gap-2 pl-6 pr-2 disabled:opacity-60 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
                  {ocupado === `chamar:${aguardando[0].id}` ? "Chamando..." : "Chamar paciente"}
                  <span aria-hidden className="h-10 w-10 grid place-items-center rounded-full bg-primary text-primary-foreground">
                    {ocupado === `chamar:${aguardando[0].id}` ? <Loader2 className="h-5 w-5 animate-spin" /> : <ICONES.avancar className="h-5 w-5" />}
                  </span>
                </button>
              </section>
            </Bloco>
          )}
          <Bloco largura={aguardando[0] ? 7 : 12} className="[&>section]:h-full">
            <FaixaStatus rotulo="Resumo da fila" grade="grid-cols-2 sm:grid-cols-3" primeiro="col-span-2" itens={[
              { titulo: "Aguardando", valor: aguardandoReais.length, icon: ICONES.fila, onAbrir: rolarPara("fila-aguardando"), rotuloAcao: "Ver a fila" },
              { titulo: "Prioridades", valor: aguardandoReais.filter(c => ehPrioridade(c.priority)).length, icon: Zap },
              { titulo: "Em atendimento", valor: emAtendimento.filter(c => !ehPacienteTeste(c.patient_name, c.cpf)).length, icon: ICONES.atividade },
              { titulo: "Finalizados", valor: finalizados.filter(c => !ehPacienteTeste(c.patient_name, c.cpf)).length, icon: ICONES.concluido },
              { titulo: "Espera média", valor: esperaMedia === null ? "--" : duracao(esperaMedia), icon: ICONES.horario },
            ]} />
          </Bloco>
        </Grade>

        <Grade>
          <Bloco largura={8}>
        {/* Aguardando */}
        <section id="fila-aguardando" className="space-y-3 scroll-mt-4">
          <div className="rounded-3xl bg-card border border-border/60 p-4 flex flex-wrap items-center gap-3">
            <div className="min-w-0 flex-1 basis-56">
              <h3 className="text-base font-semibold text-foreground">Aguardando chamada</h3>
          {aguardando.length > 1 && aguardando.some(c => ehPrioridade(c.priority)) && aguardando.some(c => !ehPrioridade(c.priority)) ? (
            <p className="text-sm text-secondary-foreground flex items-start gap-2">
              <Zap className="h-4 w-4 mt-0.5 shrink-0 text-amber-600" />
              <span>A fila alterna prioridade e normal. Agora é a vez de <b className="text-foreground">{vezDe === "prioridade" ? "um paciente prioritário" : "um paciente normal"}</b>.</span>
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">Fila de hoje, na ordem de chamada.</p>
          )}
            </div>
          <BotaoOcupado variant="outline" onClick={atualizarFila} ocupado={atualizando} textoOcupado="Atualizando..." className="h-10 rounded-full">
            <ICONES.atualizar className="h-4 w-4" /> Atualizar
          </BotaoOcupado>
          </div>
          <Listagem
            rotulo="Pacientes aguardando chamada"
            itens={aguardando}
            chave={p => p.id}
            nome={p => p.patient_name}
            meta={p => <MetaPaciente c={p} posicao={aguardando.indexOf(p) + 1} />}
            colunas={[{ id: "espera", titulo: "Espera", celula: p => <Tempo c={p} agora={agora} /> }]}
            status={situacaoPrioridade}
            selecionado={aguardando[0]?.id}
            destaque={destaque}
            acoesExtras={p => (
              <>
                <BotaoHistorico onClick={() => setDossie(p)} />
                <BotaoAcao onClick={() => chamar(p)} disabled={!!ocupado} ocupado={ocupado === `chamar:${p.id}`} cor={p.id === aguardando[0]?.id ? "cinza" : "primario"} titulo="Chamar no painel" icone={Play}>
                  Chamar paciente
                </BotaoAcao>
              </>
            )}
            carregando={!filaCarregada}
            erro={erroFila}
            onTentarNovamente={atualizarFila}
            alturaMaxima={null}
            vazio={{ titulo: "Nenhum paciente aguardando", dica: "Quando a recepção confirmar a chegada, o paciente aparece aqui.", icon: ICONES.fila }}
          />
        </section>

          </Bloco>
          <Bloco largura={4} className="md:col-span-12 xl:sticky xl:top-4 xl:max-h-[calc(100vh-2rem)] xl:overflow-y-auto">
        {/* Em atendimento */}
        {(
          <section className="space-y-3">
            <TituloSecao texto="Chamados / em atendimento" />
            <Listagem
              rotulo="Pacientes chamados ou em atendimento"
              itens={emAtendimento}
              chave={p => p.id}
              nome={p => p.patient_name}
              meta={p => <MetaPaciente c={p} />}
              colunas={[{ id: "tempo", titulo: "Em atendimento", celula: p => <Tempo c={p} agora={agora} /> }]}
              status={situacaoPrioridade}
              destaque={destaque}
              acoesExtras={p => (
                <>
                  <BotaoHistorico onClick={() => setDossie(p)} />
                  <BotaoAcao onClick={() => chamar(p)} disabled={!!ocupado} ocupado={ocupado === `chamar:${p.id}`} cor="cinza" titulo="Chamar de novo no painel" icone={Volume2}>Rechamar</BotaoAcao>
                  <BotaoAcao onClick={() => atendido(p)} disabled={!!ocupado} ocupado={ocupado === `atendido:${p.id}`} cor="verde" titulo="Paciente atendido" icone={CheckCircle2}>Atendido</BotaoAcao>
                  <BotaoAcao onClick={() => faltou(p)} disabled={!!ocupado} ocupado={ocupado === `faltou:${p.id}`} cor="vermelho" titulo="Foi chamado e não compareceu" icone={UserMinus}>Faltou</BotaoAcao>
                </>
              )}
              carregando={!filaCarregada}
              erro={erroFila}
              onTentarNovamente={atualizarFila}
              alturaMaxima={null}
              vazio={{ titulo: "Nenhum paciente em atendimento", dica: "Quem você chamar no painel aparece aqui.", icon: ICONES.atividade }}
            />
          </section>
        )}

        {/* Finalizados */}
        {(
          <section className="space-y-3">
            <button onClick={() => finalizados.length > 0 && setVerFinalizados(v => !v)} aria-expanded={verFinalizados} className="w-full flex items-center gap-3 text-left rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
              <TituloSecao texto={`Finalizados hoje (${finalizados.length})`} />
              {finalizados.length === 0 ? null : verFinalizados ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
            </button>
            {(finalizados.length === 0 || verFinalizados) && (
              <Listagem
                rotulo="Pacientes finalizados hoje"
                itens={finalizados}
                chave={p => p.id}
                nome={p => p.patient_name}
                meta={p => <MetaPaciente c={p} />}
                status={p => ({ rotulo: p.status === "Falta" ? "Faltou" : p.status, tom: p.status === "Falta" ? "perigo" : "sucesso" })}
                destaque={destaque}
                acoesExtras={p => (
                  <>
                    <BotaoHistorico onClick={() => setDossie(p)} />
                    <BotaoAcao onClick={() => voltarParaFila(p)} disabled={!!ocupado} ocupado={ocupado === `voltar:${p.id}`} cor="cinza" titulo="Voltar para a fila" icone={RotateCcw}>Voltar para a fila</BotaoAcao>
                  </>
                )}
                porPagina={10}
                carregando={!filaCarregada}
                erro={erroFila}
                onTentarNovamente={atualizarFila}
                alturaMaxima={null}
                vazio={{ titulo: "Nenhum atendimento finalizado hoje", icon: ICONES.concluido }}
              />
            )}
          </section>
        )}
          </Bloco>
        </Grade>
      </main>
      <DossieLateral consulta={dossie} onClose={() => setDossie(null)} supabase={supabase} />
    </div>
  )
}

// ---------- Componentes ----------

function TituloSecao({ texto }: { texto: string }) {
  return (
    <div className="flex items-center gap-3 flex-1">
      <h3 className="text-base font-semibold text-foreground">{texto}</h3>
      <div className="h-px flex-1 bg-border" />
    </div>
  )
}

const situacaoPrioridade = (c: Consulta) =>
  ehPrioridade(c.priority) ? { rotulo: c.priority || "Prioridade", tom: "atencao" as const } : { rotulo: "Normal", tom: "neutro" as const }

// Dados secundários da linha: posição, tipo, encaixe, horários e idade
function MetaPaciente({ c, posicao }: { c: Consulta; posicao?: number }) {
  const anos = idade(c.birth_date)
  return (
    <>
      <span className="flex flex-wrap items-center gap-1.5">
        {posicao !== undefined && <b className="text-sm text-foreground">{posicao}º na fila</b>}
        <span>{c.tipo_consulta || "Primeira consulta"}</span>
        {c.encaixe && <SeloStatus rotulo="Encaixe" tom="perigo" className="py-0.5" />}
      </span>
      <span className="block">
        Chegou às {hora(c.arrival_time)}{anos !== null ? ` · ${anos} anos` : ""}
        {c.called_at ? ` · chamado às ${hora(c.called_at)}${(c.call_count || 0) > 1 ? ` (${c.call_count}x)` : ""}` : ""}
      </span>
    </>
  )
}

// Espera na fila ou duração do atendimento
function Tempo({ c, agora }: { c: Consulta; agora: Date }) {
  const emAtend = c.status === "Em Atendimento"
  const min = minutosDesde(emAtend ? c.called_at : c.arrival_time, agora)
  if (min === null) return <span className="text-muted-foreground">-</span>
  const Icone = emAtend ? Timer : Clock
  return (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap px-2 py-0.5 rounded-md text-xs font-medium border tabular-nums", emAtend ? "bg-sky-50 text-sky-800 border-sky-200" : corEspera(min))}>
      <Icone aria-hidden className="h-3 w-3" /> {duracao(min)}
    </span>
  )
}

function BotaoHistorico({ onClick }: { onClick: () => void }) {
  return <BotaoAcao onClick={onClick} cor="cinza" titulo="Ver histórico do paciente" icone={FolderOpen}>Histórico</BotaoAcao>
}

// Histórico do paciente (consultas e exames anteriores), sem sair da fila
function DossieLateral({ consulta, onClose, supabase }: { consulta: Consulta | null; onClose: () => void; supabase: any }) {
  const [consultas, setConsultas] = useState<any[]>([])
  const [exames, setExames] = useState<any[]>([])
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState(false)
  const [tentativa, setTentativa] = useState(0)

  useEffect(() => {
    if (!consulta) return
    let vivo = true
    ;(async () => {
      setCarregando(true)
      setErro(false)
      setConsultas([])
      setExames([])
      const cpf = consulta.cpf || ""
      let qc = supabase.from("consultations").select("*").order("date", { ascending: false }).limit(30)
      qc = cpf ? qc.eq("cpf", cpf) : qc.eq("patient_name", consulta.patient_name)
      let qe = supabase.from("exam_appointments").select("*").order("exam_date", { ascending: false }).limit(30)
      qe = cpf ? qe.eq("cpf", cpf) : qe.eq("patient_name", consulta.patient_name)
      const [c, e] = await Promise.all([qc, qe])
      if (!vivo) return
      setConsultas((c.data || []).filter((x: any) => x.id !== consulta.id))
      setExames(e.data || [])
      setErro(!!(c.error || e.error))
      setCarregando(false)
    })()
    return () => { vivo = false }
  }, [consulta, supabase, tentativa])

  const data = (d?: string) => { try { return d ? format(parseISO(d), "dd/MM/yyyy") : "--" } catch { return d || "--" } }

  return (
    <Sheet open={!!consulta} onOpenChange={o => !o && onClose()}>
      <SheetContent side="right" className="w-full sm:max-w-[520px] p-0 gap-0 bg-background flex flex-col overflow-hidden">
        <SheetHeader className="px-4 sm:px-5 py-4 pr-12 bg-card border-b space-y-1">
          <SheetTitle className="text-base font-semibold text-foreground leading-tight">{consulta?.patient_name}</SheetTitle>
          <SheetDescription className="text-sm text-muted-foreground">Consultas e exames anteriores deste paciente</SheetDescription>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {!carregando && !erro && (
            <div className="grid grid-cols-2 gap-3">
              {[{ r: "Consultas anteriores", v: consultas.length, i: ICONES.consulta }, { r: "Exames", v: exames.length, i: ICONES.exames }].map(k => (
                <div key={k.r} className="rounded-2xl border bg-card shadow-xs p-4 space-y-2 min-w-0">
                  <Selo icon={k.i} />
                  <p className="text-[34px] font-semibold tabular-nums leading-none text-foreground">{k.v}</p>
                  <p className="text-xs text-muted-foreground">{k.r}</p>
                </div>
              ))}
            </div>
          )}
          <section className="space-y-3">
            <TituloSecao texto="Consultas anteriores" />
            <Listagem
              rotulo="Consultas anteriores"
              tituloNome="Consulta"
              itens={consultas}
              chave={x => String(x.id)}
              nome={x => x.tipo_consulta || "Primeira consulta"}
              meta={x => `${data(x.date)}${x.doctor_name ? ` · ${x.doctor_name}` : ""}`}
              status={x => (x.status ? { rotulo: x.status, tom: "neutro" } : null)}
              porPagina={10}
              chaveFiltro={consulta?.id}
              carregando={carregando}
              erro={erro}
              onTentarNovamente={() => setTentativa(t => t + 1)}
              alturaMaxima={null}
              vazio={{ titulo: "Nenhuma outra consulta registrada", icon: ICONES.historico }}
            />
          </section>
          <section className="space-y-3">
            <TituloSecao texto="Exames" />
            <Listagem
              rotulo="Exames do paciente"
              tituloNome="Exame"
              itens={exames}
              chave={x => String(x.id)}
              nome={x => x.procedure_name || "Exame"}
              meta={x => `${data(x.exam_date)}${x.result_delivered ? " · resultado entregue" : ""}`}
              status={x => (x.status ? { rotulo: x.status.charAt(0).toUpperCase() + x.status.slice(1), tom: "neutro" } : null)}
              porPagina={10}
              chaveFiltro={consulta?.id}
              carregando={carregando}
              erro={erro}
              onTentarNovamente={() => setTentativa(t => t + 1)}
              alturaMaxima={null}
              vazio={{ titulo: "Nenhum exame registrado", icon: ICONES.exames }}
            />
          </section>
        </div>
      </SheetContent>
    </Sheet>
  )
}

const CORES_BOTAO = {
  primario: "bg-primary hover:bg-brand-strong text-primary-foreground border-primary",
  verde: "bg-card hover:bg-emerald-50 text-emerald-800 border-emerald-600",
  vermelho: "bg-card hover:bg-red-50 text-destructive border-destructive",
  cinza: "bg-card hover:bg-muted text-foreground border-input",
}

function BotaoAcao({
  onClick, disabled, ocupado, cor, titulo, icone: Icone, children,
}: {
  onClick: () => void
  disabled?: boolean
  ocupado?: boolean
  cor: keyof typeof CORES_BOTAO
  titulo: string
  icone: React.ElementType
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-busy={ocupado}
      title={titulo}
      className={cn(
        "h-10 px-3 rounded-lg border text-sm font-semibold flex items-center gap-2 whitespace-nowrap transition-colors disabled:opacity-60 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        CORES_BOTAO[cor],
      )}
    >
      {ocupado ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <Icone aria-hidden className="h-4 w-4" />}
      {children}
    </button>
  )
}
