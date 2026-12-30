"use client"

/** Blocos de layout compartilhados. Só apresentação: nada aqui consulta ou grava dados. */
import {
  Activity, AlertTriangle, ArrowLeft, ArrowRight, BarChart3, BedDouble, BriefcaseMedical, Building2, CalendarCheck, CalendarClock, CalendarDays,
  CalendarPlus, Check, CheckCircle2, ClipboardCheck, ClipboardList, Clock, Download, Eye, FileCheck2, FileDown, FileText, FileUp,
  Filter, FlaskConical, HeartPulse, History, Hospital, Hourglass, Inbox, LayoutDashboard, ListOrdered, LogOut, Megaphone, MonitorPlay,
  PackageCheck, Pencil, Plus, Printer, RefreshCw, Repeat2, Search, Settings, Signpost, Siren, Stethoscope, Trash2,
  Trophy, UserCheck, UserPlus, UserRound, UserRoundCog, Users, Volume2, X, XCircle, type LucideIcon,
} from "lucide-react"
import { cn } from "@/lib/utils"

/** Um significado, um ícone. Use sempre daqui. */
export const ICONES = {
  // Módulos
  dashboard: LayoutDashboard, internacoes: BedDouble, triagem: ClipboardCheck, consulta: Stethoscope,
  retorno: Repeat2, exames: FlaskConical, entrega: PackageCheck, pacientes: Users, admin: Settings, hospital: Hospital,
  uti: HeartPulse, destino: Signpost,
  // Entidades
  paciente: UserRound, medico: BriefcaseMedical, recepcionista: UserRoundCog, procedencia: Building2,
  data: CalendarDays, horario: Clock, agendar: CalendarPlus, agenda: CalendarClock, vagas: CalendarCheck,
  chegada: UserCheck, fila: ListOrdered, chamar: Megaphone, voz: Volume2, painelTv: MonitorPlay,
  formulario: ClipboardList, documento: FileText, historico: History, resultado: FileCheck2,
  grafico: BarChart3, ranking: Trophy, atividade: Activity, urgencia: Siren,
  // Estados
  concluido: CheckCircle2, pendente: Hourglass, cancelado: XCircle, alerta: AlertTriangle, vazio: Inbox,
  // Ações
  novo: Plus, novoPaciente: UserPlus, editar: Pencil, excluir: Trash2, ver: Eye, buscar: Search, filtrar: Filter,
  imprimir: Printer, exportar: Download, pdf: FileDown, importar: FileUp, atualizar: RefreshCw,
  voltar: ArrowLeft, avancar: ArrowRight, confirmar: Check, fechar: X, sair: LogOut,
} satisfies Record<string, LucideIcon>

const CARTAO = "bg-card rounded-3xl border border-border/60"
const FOCO = "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"

/** Quadrado com ícone em destaque. */
export function Selo({ icon: Icon, className }: { icon: LucideIcon; className?: string }) {
  return (
    <span aria-hidden className={cn("h-10 w-10 shrink-0 grid place-items-center rounded-xl bg-brand-soft text-brand-strong", className)}>
      <Icon className="h-5 w-5" />
    </span>
  )
}

/** Topo em uma linha: título, `meio` (números ou passos) e ações. Abaixo do xl o meio desce para a linha de baixo. */
export function CabecalhoPagina({ titulo, descricao, meio, acoes, className }: { icon: LucideIcon; titulo: string; descricao?: React.ReactNode; meio?: React.ReactNode; acoes?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-center gap-3", className)}>
      <div className="min-w-0 mr-auto">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground leading-tight">{titulo}</h1>
        {descricao && <p className="text-sm text-muted-foreground">{descricao}</p>}
      </div>
      {meio && <div className="min-w-0 flex-1 max-[1365px]:order-last max-[1365px]:basis-full">{meio}</div>}
      {acoes && <div className="flex flex-wrap items-center gap-2">{acoes}</div>}
    </div>
  )
}

/** Classe para SheetContent virar um popup central (formulários e detalhes). Use com side="right". */
export const POPUP = "popup-app max-h-[calc(100dvh-1.5rem)] inset-auto left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-auto w-[calc(100%-2rem)] sm:max-w-3xl gap-0 p-0 bg-background flex flex-col overflow-hidden rounded-3xl border data-[state=open]:slide-in-from-right-0 data-[state=closed]:slide-out-to-right-0 data-[state=open]:zoom-in-95 data-[state=closed]:zoom-out-95 data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0 data-[state=open]:duration-200 [&>div]:px-6 [&>div:first-of-type]:bg-card"

/** Grade de 12 colunas. Os filhos são `Bloco` (ou usam col-span-* próprio). */
export function Grade({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("grid grid-cols-12 gap-4 items-start", className)}>{children}</div>
}

const LARGURAS = {
  3: "col-span-12 sm:col-span-6 xl:col-span-3",
  4: "col-span-12 md:col-span-6 xl:col-span-4",
  5: "col-span-12 xl:col-span-5",
  6: "col-span-12 lg:col-span-6",
  7: "col-span-12 xl:col-span-7",
  8: "col-span-12 xl:col-span-8",
  9: "col-span-12 xl:col-span-9",
  12: "col-span-12",
} as const

export function Bloco({ largura = 12, children, className }: { largura?: keyof typeof LARGURAS; children: React.ReactNode; className?: string }) {
  return <div className={cn(LARGURAS[largura], "min-w-0 space-y-4", className)}>{children}</div>
}

/** Busca e filtros à esquerda, ações em `fim`. `fixa` gruda abaixo do topo. */
export function BarraFerramentas({ children, fim, fixa, className }: { children: React.ReactNode; fim?: React.ReactNode; fixa?: boolean; className?: string }) {
  return (
    <div className={cn(CARTAO, "p-3 flex flex-wrap items-center gap-3", fixa && "lg:sticky lg:top-16 z-20", className)}>
      <div className="flex flex-wrap items-center gap-3 flex-1 min-w-0">{children}</div>
      {fim && <div className="flex flex-wrap items-center gap-2">{fim}</div>}
    </div>
  )
}

/** Detalhe ao lado da lista. No xl fica fixo à direita; abaixo disso, empilha na grade. */
export function PainelLateral({ icon, titulo, detalhe, onFechar, rodape, children, className }: { icon: LucideIcon; titulo: string; detalhe?: React.ReactNode; onFechar?: () => void; rodape?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <aside aria-label={titulo} className={cn(CARTAO, "min-w-0 flex flex-col xl:sticky xl:top-20 xl:max-h-[calc(100vh-6rem)]", className)}>
      <div className="flex items-start gap-3 p-4 border-b">
        <Selo icon={icon} />
        <div className="flex-1 min-w-0">
          <h2 className="text-base font-semibold text-foreground leading-tight">{titulo}</h2>
          {detalhe && <p className="text-xs text-muted-foreground">{detalhe}</p>}
        </div>
        {onFechar && (
          <button type="button" onClick={onFechar} aria-label="Fechar detalhe" className={cn("h-8 w-8 grid place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground", FOCO)}>
            <X aria-hidden className="h-4 w-4" />
          </button>
        )}
      </div>
      <div className="p-4 space-y-4 overflow-y-auto">{children}</div>
      {rodape && <div className="p-4 border-t flex flex-wrap gap-2">{rodape}</div>}
    </aside>
  )
}

/** Linha de etapas. `atual` é o índice (base 0). Sem `onSelecionar`, é só indicação. */
export function Etapas({ itens, atual, onSelecionar, className }: { itens: { rotulo: string; detalhe?: React.ReactNode; icon?: LucideIcon }[]; atual: number; onSelecionar?: (i: number) => void; className?: string }) {
  return (
    <ol className={cn(CARTAO, "p-4 flex overflow-x-auto no-scrollbar", className)}>
      {itens.map((e, i) => {
        const feito = i < atual
        const ativo = i === atual
        const Icon = feito ? Check : e.icon
        const miolo = (
          <>
            <span className={cn("relative z-10 h-9 w-9 grid place-items-center rounded-full border text-sm font-semibold",
              ativo ? "bg-primary border-primary text-primary-foreground" : feito ? "bg-brand-soft border-brand-soft text-brand-strong" : "bg-card text-muted-foreground")}>
              {Icon ? <Icon aria-hidden className="h-4 w-4" /> : i + 1}
            </span>
            <span className={cn("text-xs", ativo ? "font-semibold text-foreground" : "font-medium text-muted-foreground")}>{e.rotulo}</span>
            {e.detalhe && <span className="text-xs text-muted-foreground">{e.detalhe}</span>}
          </>
        )
        return (
          <li key={e.rotulo} aria-current={ativo ? "step" : undefined} className="relative flex-1 min-w-24 flex justify-center text-center">
            {i > 0 && <span aria-hidden className={cn("absolute top-[18px] right-1/2 w-full h-0.5", i <= atual ? "bg-primary" : "bg-border")} />}
            {onSelecionar
              ? <button type="button" onClick={() => onSelecionar(i)} className={cn("relative flex flex-col items-center gap-1 rounded-lg px-1", FOCO)}>{miolo}</button>
              : <div className="relative flex flex-col items-center gap-1 px-1">{miolo}</div>}
          </li>
        )
      })}
    </ol>
  )
}

export function EstadoVazio({ icon = Inbox, titulo, dica, children, className }: { icon?: LucideIcon; titulo: string; dica?: React.ReactNode; children?: React.ReactNode; className?: string }) {
  return (
    <div className={cn(CARTAO, "px-5 py-10 flex flex-col items-center gap-2 text-center", className)}>
      <Selo icon={icon} className="h-14 w-14 rounded-2xl bg-muted text-muted-foreground" />
      <p className="text-base font-semibold text-foreground">{titulo}</p>
      {dica && <p className="max-w-sm text-sm text-muted-foreground">{dica}</p>}
      {children && <div className="mt-1 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  )
}
