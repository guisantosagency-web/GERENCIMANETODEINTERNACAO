"use client"

import { useMemo, useRef, useState } from "react"
import { useAuth, type Consultation } from "@/lib/auth-context"
import { Input } from "@/components/ui/input"
import {
    CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Edit, FileText, Fingerprint,
    Loader2, Phone, RefreshCw, Search, Siren, Trash2, UserRound, Users, X,
} from "lucide-react"
import { addDays, format, isToday, parseISO, startOfToday } from "date-fns"
import { ptBR } from "date-fns/locale"
import { cn } from "@/lib/utils"
import { ehPacienteTeste } from "@/lib/paciente-teste"
import { ChegadaConsulta } from "@/components/consulta-chegada"
import { acharVaga, doModulo, type ModuloConsulta } from "@/lib/modulo-consulta"
import { EncaixeEmergencia } from "@/components/encaixe-emergencia"
import { avisar, confirmar } from "@/lib/feedback"

// Quadro de Controle das consultas: a recepção acompanha o dia por médico,
// confirma chegadas e completa os dados de cada paciente.

type FiltroStatus = "todos" | "Agendado" | "Presente" | "Atendido" | "Falta"

const STATUS: Record<string, { rotulo: string; badge: string; barra: string; ponto: string }> = {
    Agendado: { rotulo: "Agendado", badge: "bg-blue-50 text-blue-700 ring-blue-200", barra: "bg-blue-400", ponto: "bg-blue-400" },
    Presente: { rotulo: "Aguardando", badge: "bg-amber-50 text-amber-700 ring-amber-200", barra: "bg-amber-400", ponto: "bg-amber-400" },
    "Em Atendimento": { rotulo: "Em atendimento", badge: "bg-violet-50 text-violet-700 ring-violet-200", barra: "bg-violet-500", ponto: "bg-violet-500" },
    Atendido: { rotulo: "Atendido", badge: "bg-emerald-50 text-emerald-700 ring-emerald-200", barra: "bg-emerald-500", ponto: "bg-emerald-500" },
    Alta: { rotulo: "Alta", badge: "bg-emerald-50 text-emerald-700 ring-emerald-200", barra: "bg-emerald-500", ponto: "bg-emerald-500" },
    Falta: { rotulo: "Faltou", badge: "bg-red-50 text-red-700 ring-red-200", barra: "bg-red-400", ponto: "bg-red-400" },
}
const statusDe = (s: string) => STATUS[s] || { rotulo: s, badge: "bg-slate-100 text-slate-600 ring-slate-200", barra: "bg-slate-300", ponto: "bg-slate-300" }
// "Atendido" no filtro inclui as altas antigas
// "Em atendimento" conta junto com quem está aguardando (já chegou e ainda não saiu)
const grupoStatus = (s: string): FiltroStatus => (s === "Alta" ? "Atendido" : s === "Em Atendimento" ? "Presente" : (s as FiltroStatus))

const FILTROS: { value: FiltroStatus; rotulo: string }[] = [
    { value: "todos", rotulo: "Todos" },
    { value: "Agendado", rotulo: "Agendados" },
    { value: "Presente", rotulo: "Aguardando" },
    { value: "Atendido", rotulo: "Atendidos" },
    { value: "Falta", rotulo: "Faltas" },
]

const semAcento = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()

function iniciais(nome: string) {
    const p = nome.replace(/^(DR|DRA)\.?\s+/i, "").trim().split(/\s+/).filter(Boolean)
    if (!p.length) return "?"
    return ((p[0][0] || "") + (p.length > 1 ? p[p.length - 1][0] : p[0][1] || "")).toUpperCase()
}

export function ConsultationControlBoard({ modulo = "Consulta" }: { modulo?: ModuloConsulta }) {
    const { doctors, consultations, doctorSlots, updateConsultation, deleteConsultation, refreshData } = useAuth()
    const [busca, setBusca] = useState("")
    const [data, setData] = useState<string>(format(startOfToday(), "yyyy-MM-dd"))
    const [filtro, setFiltro] = useState<FiltroStatus>("todos")
    const [recolhidos, setRecolhidos] = useState<Set<string>>(new Set())
    const [editandoId, setEditandoId] = useState<string | null>(null)
    const [editForm, setEditForm] = useState<Pick<Consultation, "patient_name" | "cpf" | "sus_card" | "phone"> | null>(null)
    const [salvandoEdicao, setSalvandoEdicao] = useState(false)
    const [atualizando, setAtualizando] = useState(false)
    const [encaixeAberto, setEncaixeAberto] = useState(false)
    const seletorData = useRef<HTMLInputElement>(null)

    const dataObj = parseISO(data)
    const doDia = useMemo(() => consultations.filter(c => c.date === data && doModulo(c, modulo)), [consultations, data, modulo])

    const contagem = useMemo(() => {
        const reais = doDia.filter(c => !ehPacienteTeste(c.patient_name, c.cpf))
        const n: Record<FiltroStatus, number> = { todos: reais.length, Agendado: 0, Presente: 0, Atendido: 0, Falta: 0 }
        reais.forEach(c => { const g = grupoStatus(c.status); if (g in n) n[g]++ })
        return n
    }, [doDia])

    const visiveis = useMemo(() => {
        const termo = semAcento(busca.trim())
        return doDia.filter(c => {
            if (filtro !== "todos" && grupoStatus(c.status) !== filtro) return false
            if (!termo) return true
            return semAcento(c.patient_name).includes(termo) ||
                (c.cpf || "").replace(/\D/g, "").includes(termo.replace(/\D/g, "") || "\u0000") ||
                (c.sisreg || "").includes(termo)
        })
    }, [doDia, filtro, busca])

    // Médicos com pacientes no dia (na ordem do cadastro), cada um com seus pacientes visíveis
    const grupos = useMemo(() => {
        return doctors
            .map(doc => {
                const todos = doDia.filter(c => String(c.doctor_id) === String(doc.id))
                const lista = visiveis
                    .filter(c => String(c.doctor_id) === String(doc.id))
                    .sort((a, b) => (a.created_at || "").localeCompare(b.created_at || ""))
                const vaga = acharVaga(doctorSlots, doc.id, data, modulo)
                return { doc, todos, lista, vagas: vaga?.max_slots ?? null }
            })
            .filter(g => g.lista.length > 0)
    }, [doctors, doDia, visiveis, doctorSlots, data, modulo])

    const mudarDia = (delta: number) => setData(format(addDays(dataObj, delta), "yyyy-MM-dd"))

    const alternarMedico = (id: string) =>
        setRecolhidos(prev => {
            const n = new Set(prev)
            n.has(id) ? n.delete(id) : n.add(id)
            return n
        })

    const atualizar = async () => {
        setAtualizando(true)
        try { await refreshData() } finally { setAtualizando(false) }
    }

    const editar = (c: Consultation) => {
        setEditandoId(c.id)
        setEditForm({ patient_name: c.patient_name, cpf: c.cpf || "", sus_card: c.sus_card || "", phone: c.phone || "" })
    }

    const salvarEdicao = async (c: Consultation) => {
        if (!editForm) return
        if (!editForm.patient_name.trim()) { avisar("Informe o nome do paciente.", "aviso"); return }
        setSalvandoEdicao(true)
        try {
            // Parte da consulta mais recente, para não desfazer o que foi salvo no Recolhimento de dados
            await updateConsultation({ ...c, ...editForm, patient_name: editForm.patient_name.toUpperCase() })
            setEditandoId(null)
            setEditForm(null)
            avisar("Dados do paciente atualizados.", "sucesso")
        } catch {
            avisar("Não foi possível salvar. Verifique a conexão e tente de novo.", "erro")
        } finally {
            setSalvandoEdicao(false)
        }
    }

    const excluir = async (c: Consultation) => {
        if (await confirmar(`Excluir o agendamento de ${c.patient_name}? Esta ação não pode ser desfeita.`)) {
            await deleteConsultation(c.id)
            avisar("Agendamento excluído.", "sucesso")
        }
    }

    return (
        <div className="space-y-5">
            <EncaixeEmergencia
                modulo={modulo}
                aberto={encaixeAberto}
                fechar={() => setEncaixeAberto(false)}
                onEncaixado={(docId) => {
                    // Mostra o paciente encaixado: hoje, sem filtros, com o médico aberto
                    setData(format(startOfToday(), "yyyy-MM-dd"))
                    setFiltro("todos")
                    setBusca("")
                    setRecolhidos(prev => { const n = new Set(prev); n.delete(String(docId)); return n })
                }}
            />

            {/* Barra de controle */}
            <section className="rounded-3xl bg-card border border-border/60 shadow-card p-4 space-y-4">
                <div className="flex flex-col lg:flex-row gap-3 lg:items-center">
                    <div className="flex items-center gap-1.5 shrink-0">
                        <button onClick={() => mudarDia(-1)} aria-label="Dia anterior" className="h-11 w-11 grid place-items-center rounded-xl border border-border/60 bg-card hover:bg-accent/50 transition-colors">
                            <ChevronLeft className="h-4 w-4" />
                        </button>
                        <button
                            onClick={() => seletorData.current?.showPicker?.()}
                            className="relative h-11 min-w-[15rem] px-4 rounded-xl border border-border/60 bg-card hover:bg-accent/40 transition-colors flex items-center gap-2.5 text-left"
                        >
                            <CalendarDays className="h-4 w-4 text-primary shrink-0" />
                            <span className="flex-1">
                                <span className="block text-sm font-bold text-foreground capitalize leading-tight">
                                    {isToday(dataObj) ? "Hoje" : format(dataObj, "EEEE", { locale: ptBR })}
                                </span>
                                <span className="block text-[11px] text-muted-foreground leading-tight">{format(dataObj, "dd 'de' MMMM 'de' yyyy", { locale: ptBR })}</span>
                            </span>
                            <input
                                ref={seletorData}
                                type="date"
                                value={data}
                                onChange={e => e.target.value && setData(e.target.value)}
                                className="absolute inset-0 opacity-0 pointer-events-none"
                                tabIndex={-1}
                                aria-hidden
                            />
                        </button>
                        <button onClick={() => mudarDia(1)} aria-label="Próximo dia" className="h-11 w-11 grid place-items-center rounded-xl border border-border/60 bg-card hover:bg-accent/50 transition-colors">
                            <ChevronRight className="h-4 w-4" />
                        </button>
                        {!isToday(dataObj) && (
                            <button onClick={() => setData(format(startOfToday(), "yyyy-MM-dd"))} className="h-11 px-3 rounded-xl text-xs font-semibold text-primary hover:bg-primary/10 transition-colors">
                                Hoje
                            </button>
                        )}
                    </div>

                    <div className="relative flex-1">
                        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input
                            placeholder="Buscar paciente por nome, CPF ou SISREG"
                            className="pl-10 pr-9 rounded-xl h-11 bg-accent/30 border-border/50"
                            value={busca}
                            onChange={e => setBusca(e.target.value)}
                        />
                        {busca && (
                            <button onClick={() => setBusca("")} aria-label="Limpar busca" className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground">
                                <X className="h-4 w-4" />
                            </button>
                        )}
                    </div>

                    <button
                        onClick={() => setEncaixeAberto(true)}
                        className="h-11 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white inline-flex items-center justify-center gap-2 text-sm font-semibold shrink-0 shadow-sm shadow-rose-600/20 transition-all active:scale-[0.98]"
                    >
                        <Siren className="h-4 w-4" />
                        Encaixe de emergência
                    </button>

                    <button
                        onClick={atualizar}
                        disabled={atualizando}
                        title="Buscar atualizações (chegadas e chamadas feitas em outros computadores)"
                        className="h-11 px-4 rounded-xl border border-border/60 bg-card hover:bg-accent/50 transition-colors inline-flex items-center justify-center gap-2 text-sm font-semibold text-foreground shrink-0"
                    >
                        <RefreshCw className={cn("h-4 w-4", atualizando && "animate-spin")} />
                        Atualizar
                    </button>
                </div>

                <div className="flex gap-2 overflow-x-auto pb-0.5 -mb-0.5" role="tablist" aria-label="Filtrar por situação">
                    {FILTROS.map(f => {
                        const ativo = filtro === f.value
                        const ponto = f.value === "todos" ? null : statusDe(f.value).ponto
                        return (
                            <button
                                key={f.value}
                                role="tab"
                                aria-selected={ativo}
                                onClick={() => setFiltro(f.value)}
                                className={cn(
                                    "shrink-0 h-9 pl-3 pr-2 rounded-full text-xs font-semibold inline-flex items-center gap-2 border transition-all",
                                    ativo ? "bg-foreground text-background border-foreground" : "bg-card text-muted-foreground border-border/60 hover:text-foreground hover:border-border",
                                )}
                            >
                                {ponto && <span className={cn("h-2 w-2 rounded-full", ponto)} />}
                                {f.rotulo}
                                <span className={cn("min-w-6 h-6 px-1.5 rounded-full grid place-items-center tabular-nums text-[11px]", ativo ? "bg-background/20" : "bg-accent/60")}>
                                    {contagem[f.value]}
                                </span>
                            </button>
                        )
                    })}
                </div>
            </section>

            {/* Médicos */}
            {grupos.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 px-6 rounded-3xl border border-dashed border-border/60 bg-card/40 text-center">
                    <div className="h-14 w-14 rounded-2xl bg-accent/60 grid place-items-center mb-4">
                        <Users className="h-6 w-6 text-muted-foreground" />
                    </div>
                    <p className="font-semibold text-foreground">
                        {doDia.length === 0 ? "Nenhuma consulta neste dia" : "Nenhum paciente encontrado"}
                    </p>
                    <p className="text-sm text-muted-foreground mt-1">
                        {doDia.length === 0 ? "Use as setas para ver outros dias ou faça um novo agendamento." : "Tente outro nome ou mude o filtro de situação."}
                    </p>
                    {(busca || filtro !== "todos") && doDia.length > 0 && (
                        <button onClick={() => { setBusca(""); setFiltro("todos") }} className="mt-4 h-9 px-4 rounded-xl text-sm font-semibold text-primary hover:bg-primary/10">
                            Limpar filtros
                        </button>
                    )}
                </div>
            ) : (
                grupos.map(({ doc, todos, lista, vagas }) => {
                    const aberto = !recolhidos.has(String(doc.id))
                    const ocupadas = todos.filter(c => !c.encaixe).length
                    const encaixes = todos.length - ocupadas
                    const pct = vagas ? Math.min(100, (ocupadas / vagas) * 100) : 0
                    const porStatus = (s: FiltroStatus) => todos.filter(c => grupoStatus(c.status) === s).length
                    return (
                        <section key={doc.id} className="rounded-3xl bg-card border border-border/60 shadow-card overflow-hidden">
                            <button
                                onClick={() => alternarMedico(String(doc.id))}
                                aria-expanded={aberto}
                                className="w-full px-5 py-4 flex items-center gap-4 text-left hover:bg-accent/20 transition-colors"
                            >
                                <div className="h-11 w-11 shrink-0 rounded-2xl bg-emerald-500/10 text-emerald-600 grid place-items-center text-sm font-bold">
                                    {iniciais(doc.name)}
                                </div>
                                <div className="min-w-0 flex-1">
                                    <h3 className="font-bold text-foreground truncate">{doc.name}</h3>
                                    <p className="text-xs text-muted-foreground truncate">{doc.specialty || "Clínica geral"}</p>
                                </div>

                                <div className="hidden md:flex items-center gap-3 text-xs text-muted-foreground">
                                    {(["Agendado", "Presente", "Atendido", "Falta"] as FiltroStatus[]).map(s => {
                                        const n = porStatus(s)
                                        if (!n) return null
                                        return (
                                            <span key={s} className="inline-flex items-center gap-1.5" title={statusDe(s).rotulo}>
                                                <span className={cn("h-2 w-2 rounded-full", statusDe(s).ponto)} />
                                                <span className="font-semibold text-foreground tabular-nums">{n}</span>
                                                <span className="hidden xl:inline">{statusDe(s).rotulo.toLowerCase()}</span>
                                            </span>
                                        )
                                    })}
                                </div>

                                <div className="w-32 shrink-0 text-right">
                                    <p className="text-sm font-bold text-foreground tabular-nums">
                                        {ocupadas}{vagas !== null && <span className="text-muted-foreground font-medium">/{vagas}</span>}
                                        <span className="text-xs font-medium text-muted-foreground"> {vagas !== null ? "vagas" : ocupadas === 1 ? "paciente" : "pacientes"}</span>
                                    </p>
                                    {encaixes > 0 && (
                                        <p className="text-[11px] font-semibold text-rose-600">+{encaixes} {encaixes === 1 ? "encaixe" : "encaixes"}</p>
                                    )}
                                    {vagas !== null && (
                                        <div className="h-1.5 mt-1 rounded-full bg-accent/70 overflow-hidden">
                                            <div className={cn("h-full rounded-full", pct >= 100 ? "bg-red-400" : "bg-emerald-500")} style={{ width: `${pct}%` }} />
                                        </div>
                                    )}
                                </div>
                                <ChevronDown className={cn("h-5 w-5 text-muted-foreground shrink-0 transition-transform", aberto && "rotate-180")} />
                            </button>

                            {aberto && (
                                <ol className="border-t border-border/50 divide-y divide-border/40 animate-in fade-in duration-200">
                                    {lista.map((c, i) => {
                                        const st = statusDe(c.status)
                                        const editando = editandoId === c.id
                                        return (
                                            <li key={c.id} className="relative pl-6 pr-5 py-5 space-y-4">
                                                <span className={cn("absolute left-0 top-0 bottom-0 w-1", st.barra)} aria-hidden />

                                                {/* Cabeçalho do paciente */}
                                                <div className="flex items-start gap-3">
                                                    <span className="h-7 w-7 shrink-0 rounded-lg bg-accent/60 text-muted-foreground grid place-items-center text-xs font-bold tabular-nums mt-0.5">
                                                        {i + 1}
                                                    </span>
                                                    <div className="min-w-0 flex-1">
                                                        {editando ? (
                                                            <Input
                                                                autoFocus
                                                                value={editForm?.patient_name || ""}
                                                                onChange={e => setEditForm(f => f && { ...f, patient_name: e.target.value })}
                                                                className="h-10 rounded-xl font-bold uppercase max-w-md"
                                                            />
                                                        ) : (
                                                            <div className="flex flex-wrap items-center gap-2">
                                                                <h4 className="text-base font-bold text-foreground uppercase truncate">{c.patient_name}</h4>
                                                                <span className={cn("px-2 py-0.5 rounded-full text-[11px] font-semibold ring-1 ring-inset", st.badge)}>{st.rotulo}</span>
                                                                {c.encaixe && (
                                                                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold ring-1 ring-inset bg-rose-50 text-rose-700 ring-rose-200 inline-flex items-center gap-1">
                                                                        <Siren className="h-3 w-3" /> Encaixe
                                                                    </span>
                                                                )}
                                                            </div>
                                                        )}
                                                        {!editando && (
                                                            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                                                                <span className="inline-flex items-center gap-1.5"><Fingerprint className="h-3.5 w-3.5" />{c.cpf || "Sem CPF"}</span>
                                                                <span className="inline-flex items-center gap-1.5"><FileText className="h-3.5 w-3.5" />SUS {c.sus_card || "—"}</span>
                                                                <span className="inline-flex items-center gap-1.5"><Phone className="h-3.5 w-3.5" />{c.phone || "Sem telefone"}</span>
                                                                <span className="inline-flex items-center gap-1.5"><UserRound className="h-3.5 w-3.5" />Agendado por {c.receptionist_name || "—"}</span>
                                                            </div>
                                                        )}
                                                    </div>
                                                    <div className="flex items-center gap-1 shrink-0">
                                                        {editando ? (
                                                            <>
                                                                <button onClick={() => { setEditandoId(null); setEditForm(null) }} className="h-9 px-3 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100">Cancelar</button>
                                                                <button
                                                                    onClick={() => salvarEdicao(c)}
                                                                    disabled={salvandoEdicao}
                                                                    className="h-9 px-4 rounded-xl text-xs font-semibold text-white bg-primary hover:opacity-90 inline-flex items-center gap-1.5 disabled:opacity-60"
                                                                >
                                                                    {salvandoEdicao ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                                                                    Salvar
                                                                </button>
                                                            </>
                                                        ) : (
                                                            <>
                                                                <button onClick={() => editar(c)} title="Editar dados do paciente" aria-label={`Editar ${c.patient_name}`} className="h-9 w-9 grid place-items-center rounded-xl text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors">
                                                                    <Edit className="h-4 w-4" />
                                                                </button>
                                                                <button onClick={() => excluir(c)} title="Excluir agendamento" aria-label={`Excluir agendamento de ${c.patient_name}`} className="h-9 w-9 grid place-items-center rounded-xl text-muted-foreground hover:text-red-600 hover:bg-red-50 transition-colors">
                                                                    <Trash2 className="h-4 w-4" />
                                                                </button>
                                                            </>
                                                        )}
                                                    </div>
                                                </div>

                                                {editando && editForm && (
                                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pl-10 animate-in fade-in duration-200">
                                                        {([
                                                            { campo: "cpf", rotulo: "CPF", ph: "000.000.000-00" },
                                                            { campo: "sus_card", rotulo: "Cartão SUS", ph: "000 0000 0000 0000" },
                                                            { campo: "phone", rotulo: "Telefone", ph: "(99) 99999-9999" },
                                                        ] as const).map(f => (
                                                            <label key={f.campo} className="space-y-1.5">
                                                                <span className="text-[10px] font-bold uppercase text-muted-foreground ml-1">{f.rotulo}</span>
                                                                <Input
                                                                    value={editForm[f.campo] || ""}
                                                                    placeholder={f.ph}
                                                                    onChange={e => setEditForm(prev => prev && { ...prev, [f.campo]: e.target.value })}
                                                                    onKeyDown={e => { if (e.key === "Enter") salvarEdicao(c) }}
                                                                    className="h-10 rounded-xl"
                                                                />
                                                            </label>
                                                        ))}
                                                    </div>
                                                )}

                                                <div className="pl-10 space-y-4">
                                                    <ChegadaConsulta consultation={c} />
                                                </div>
                                            </li>
                                        )
                                    })}
                                </ol>
                            )}
                        </section>
                    )
                })
            )}
        </div>
    )
}
