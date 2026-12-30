"use client"

import { useMemo, useRef, useState } from "react"
import { useAuth, type Consultation } from "@/lib/auth-context"
import { Input } from "@/components/ui/input"
import {
    CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Edit,
    RefreshCw, Search, Siren, Trash2, X,
} from "lucide-react"
import { addDays, format, isToday, parseISO, startOfToday } from "date-fns"
import { ptBR } from "date-fns/locale"
import { cn } from "@/lib/utils"
import { ehPacienteTeste } from "@/lib/paciente-teste"
import { ChegadaConsulta } from "@/components/consulta-chegada"
import { acharVaga, doModulo, type ModuloConsulta } from "@/lib/modulo-consulta"
import { EncaixeEmergencia } from "@/components/encaixe-emergencia"
import { avisar, confirmar } from "@/lib/feedback"
import { BotaoOcupado, Listagem, useDestaque, type TomStatus } from "@/components/listagem"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Bloco, EstadoVazio, Grade, ICONES, PainelLateral } from "@/components/pagina"
import { FaixaStatus } from "@/app/(authenticated)/triagem/faixa"

// Quadro de Controle das consultas: a recepção acompanha o dia por médico,
// confirma chegadas e completa os dados de cada paciente.

type FiltroStatus = "todos" | "Agendado" | "Presente" | "Atendido" | "Falta"

const STATUS: Record<string, { rotulo: string; tom: TomStatus; ponto: string }> = {
    Agendado: { rotulo: "Agendado", tom: "neutro", ponto: "bg-slate-500" },
    Presente: { rotulo: "Aguardando", tom: "atencao", ponto: "bg-amber-500" },
    "Em Atendimento": { rotulo: "Em atendimento", tom: "info", ponto: "bg-sky-600" },
    Atendido: { rotulo: "Atendido", tom: "sucesso", ponto: "bg-emerald-600" },
    Alta: { rotulo: "Alta", tom: "sucesso", ponto: "bg-emerald-600" },
    Falta: { rotulo: "Faltou", tom: "perigo", ponto: "bg-red-600" },
}
const statusDe = (s: string) => STATUS[s] || { rotulo: s, tom: "neutro" as TomStatus, ponto: "bg-slate-400" }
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
    const { doctors, consultations, doctorSlots, updateConsultation, deleteConsultation, refreshData, isLoading } = useAuth()
    const [busca, setBusca] = useState("")
    const [data, setData] = useState<string>(format(startOfToday(), "yyyy-MM-dd"))
    const [filtro, setFiltro] = useState<FiltroStatus>("todos")
    const [recolhidos, setRecolhidos] = useState<Set<string>>(new Set())
    const [editandoId, setEditandoId] = useState<string | null>(null)
    const [editForm, setEditForm] = useState<Pick<Consultation, "patient_name" | "cpf" | "sus_card" | "phone"> | null>(null)
    const [salvandoEdicao, setSalvandoEdicao] = useState(false)
    const [atualizando, setAtualizando] = useState(false)
    const [encaixeAberto, setEncaixeAberto] = useState(false)
    const [excluindoId, setExcluindoId] = useState<string | null>(null)
    const [erroNome, setErroNome] = useState(false)
    const [destaque, destacar] = useDestaque()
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

    // Painel lateral: só recorta os pacientes do dia já carregados
    const reaisDoDia = doDia.filter(c => !ehPacienteTeste(c.patient_name, c.cpf))
    const emAtendimento = reaisDoDia.filter(c => c.status === "Em Atendimento")
    const naFila = reaisDoDia.filter(c => c.status === "Presente").sort((a, b) => (a.arrival_time || "").localeCompare(b.arrival_time || ""))
    const nomeMedico = (id: unknown) => doctors.find(d => String(d.id) === String(id))?.name || "—"

    const mudarDia = (delta: number) => setData(format(addDays(dataObj, delta), "yyyy-MM-dd"))

    const alternarMedico = (id: string) =>
        setRecolhidos(prev => {
            const n = new Set(prev)
            n.has(id) ? n.delete(id) : n.add(id)
            return n
        })

    const atualizar = async () => {
        setAtualizando(true)
        try {
            // Sem aviso de sucesso: refreshData não informa falhas de rede (o giro do ícone mostra o andamento)
            await refreshData()
        } finally { setAtualizando(false) }
    }

    const editar = (c: Consultation) => {
        setErroNome(false)
        setEditandoId(c.id)
        setEditForm({ patient_name: c.patient_name, cpf: c.cpf || "", sus_card: c.sus_card || "", phone: c.phone || "" })
    }

    const salvarEdicao = async (c: Consultation) => {
        if (!editForm || salvandoEdicao) return
        if (!editForm.patient_name.trim()) { setErroNome(true); return }
        setSalvandoEdicao(true)
        try {
            // Parte da consulta mais recente, para não desfazer o que foi salvo no Recolhimento de dados
            await updateConsultation({ ...c, ...editForm, patient_name: editForm.patient_name.toUpperCase() })
            setEditandoId(null)
            setEditForm(null)
            destacar(c.id)
            avisar("Dados do paciente atualizados.", "sucesso")
        } catch {
            avisar("Não foi possível salvar. Verifique a conexão e tente de novo.", "erro")
        } finally {
            setSalvandoEdicao(false)
        }
    }

    const excluir = async (c: Consultation) => {
        if (await confirmar(`Excluir o agendamento de ${c.patient_name}? Esta ação não pode ser desfeita.`)) {
            setExcluindoId(c.id)
            try {
                // Sem aviso de sucesso: deleteConsultation não informa se o banco recusou
                await deleteConsultation(c.id)
            } finally {
                setExcluindoId(null)
            }
        }
    }

    const emEdicao = consultations.find(c => c.id === editandoId)
    const fecharEdicao = () => { if (!salvandoEdicao) { setEditandoId(null); setEditForm(null) } }

    return (
        <div className="space-y-4">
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

            <Grade>
            <Bloco largura={8}>
            <section aria-label="Quadro do dia" className="min-w-0 space-y-4 rounded-3xl border border-border/60 bg-card p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-1.5 min-w-0 w-full sm:w-auto">
                        <button onClick={() => mudarDia(-1)} aria-label="Dia anterior" className="h-10 w-10 shrink-0 grid place-items-center rounded-full border border-input bg-card hover:bg-muted transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
                            <ChevronLeft className="h-4 w-4" />
                        </button>
                        <button
                            onClick={() => seletorData.current?.showPicker?.()}
                            className="relative h-10 flex-1 min-w-0 sm:flex-none sm:w-60 px-3 rounded-full border border-input bg-card hover:bg-muted transition-colors flex items-center gap-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                        >
                            <CalendarDays className="h-4 w-4 text-muted-foreground shrink-0" />
                            <span className="flex-1 min-w-0">
                                <span className="block text-sm font-semibold text-foreground capitalize leading-tight truncate">
                                    {isToday(dataObj) ? "Hoje" : format(dataObj, "EEEE", { locale: ptBR })}
                                </span>
                                <span className="block text-xs text-muted-foreground leading-tight truncate">{format(dataObj, "dd 'de' MMMM 'de' yyyy", { locale: ptBR })}</span>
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
                        <button onClick={() => mudarDia(1)} aria-label="Próximo dia" className="h-10 w-10 shrink-0 grid place-items-center rounded-full border border-input bg-card hover:bg-muted transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
                            <ChevronRight className="h-4 w-4" />
                        </button>
                        {!isToday(dataObj) && (
                            <button onClick={() => setData(format(startOfToday(), "yyyy-MM-dd"))} className="h-10 shrink-0 px-3 rounded-full text-sm font-medium text-primary hover:bg-brand-soft transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
                                Hoje
                            </button>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                    <button
                        onClick={() => setEncaixeAberto(true)}
                        className="h-10 px-4 rounded-full border border-destructive bg-card text-destructive hover:bg-red-50 inline-flex items-center justify-center gap-2 text-sm font-semibold shrink-0 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    >
                        <Siren className="h-4 w-4" />
                        Encaixe de emergência
                    </button>

                    <button
                        onClick={atualizar}
                        disabled={atualizando}
                        title="Buscar atualizações (chegadas e chamadas feitas em outros computadores)"
                        className="h-10 w-10 rounded-full border border-input bg-card hover:bg-muted transition-colors inline-flex items-center justify-center gap-2 text-sm font-medium text-foreground shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    >
                        <RefreshCw className={cn("h-4 w-4", atualizando && "animate-spin")} />
                        <span className="sr-only">Atualizar</span>
                    </button>
                    </div>
                </div>

                <FaixaStatus
                    rotulo="Filtrar por situação"
                    className="@lg:grid-cols-3 @2xl:grid-cols-5"
                    itens={FILTROS.map(x => ({ titulo: x.rotulo, valor: contagem[x.value], ativo: filtro === x.value, onClick: () => setFiltro(x.value) }))}
                />

                <div className="flex">
                    <div className="relative flex-1 min-w-0">
                        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input
                            placeholder="Buscar paciente por nome, CPF ou SISREG"
                            className="h-10 rounded-full bg-muted border-transparent pl-10 pr-9"
                            value={busca}
                            onChange={e => setBusca(e.target.value)}
                        />
                        {busca && (
                            <button onClick={() => setBusca("")} aria-label="Limpar busca" className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-muted-foreground hover:text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
                                <X className="h-4 w-4" />
                            </button>
                        )}
                    </div>

                </div>
            </section>

            {/* Médicos */}
            {grupos.length === 0 && isLoading ? (
                <Listagem rotulo="Pacientes do dia" itens={[]} chave={() => ""} nome={() => ""} carregando />
            ) : grupos.length === 0 ? (
                <EstadoVazio
                    icon={ICONES.fila}
                    titulo={doDia.length === 0 ? (modulo === "Retorno" ? "Nenhum retorno neste dia" : "Nenhuma consulta neste dia") : "Nenhum paciente encontrado"}
                    dica={doDia.length === 0 ? "Use as setas para ver outros dias ou faça um novo agendamento." : "Tente outro nome ou mude o filtro de situação."}
                >
                    {(busca || filtro !== "todos") && doDia.length > 0 && (
                        <button onClick={() => { setBusca(""); setFiltro("todos") }} className="h-9 px-4 rounded-lg border border-input bg-card text-sm font-medium text-foreground hover:bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
                            Limpar filtros
                        </button>
                    )}
                </EstadoVazio>
            ) : (
                grupos.map(({ doc, todos, lista, vagas }) => {
                    const aberto = !recolhidos.has(String(doc.id))
                    const ocupadas = todos.filter(c => !c.encaixe).length
                    const encaixes = todos.length - ocupadas
                    const pct = vagas ? Math.min(100, (ocupadas / vagas) * 100) : 0
                    const porStatus = (s: FiltroStatus) => todos.filter(c => grupoStatus(c.status) === s).length
                    return (
                        <section key={doc.id} className="rounded-3xl bg-card border border-border/60 overflow-hidden">
                            <button
                                onClick={() => alternarMedico(String(doc.id))}
                                aria-expanded={aberto}
                                className="w-full px-3 sm:px-4 py-3 flex items-center gap-3 text-left hover:bg-muted transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                            >
                                <div className="h-10 w-10 shrink-0 rounded-full bg-brand-soft text-brand-strong hidden sm:grid place-items-center text-sm font-semibold">
                                    {iniciais(doc.name)}
                                </div>
                                <div className="min-w-0 flex-1">
                                    <h3 className="text-sm font-semibold text-foreground truncate">{doc.name}</h3>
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

                                <div className="w-24 sm:w-32 shrink-0 text-right">
                                    <p className="text-sm font-semibold text-foreground tabular-nums">
                                        {ocupadas}{vagas !== null && <span className="text-muted-foreground font-medium">/{vagas}</span>}
                                        <span className="text-xs font-medium text-muted-foreground"> {vagas !== null ? (pct >= 100 ? "lotado" : "vagas") : ocupadas === 1 ? "paciente" : "pacientes"}</span>
                                    </p>
                                    {encaixes > 0 && (
                                        <p className="text-xs font-medium text-destructive">+{encaixes} {encaixes === 1 ? "encaixe" : "encaixes"}</p>
                                    )}
                                    {vagas !== null && (
                                        <div className="h-1.5 mt-1 rounded-full bg-muted overflow-hidden">
                                            <div className={cn("h-full rounded-full", pct >= 100 ? "bg-destructive" : "bg-chart")} style={{ width: `${pct}%` }} />
                                        </div>
                                    )}
                                </div>
                                <ChevronDown className={cn("h-5 w-5 text-muted-foreground shrink-0 transition-transform", aberto && "rotate-180")} />
                            </button>

                            {aberto && (
                                <div className="border-t animate-in fade-in duration-200">
                                    <Listagem
                                        rotulo={`Pacientes de ${doc.name}`}
                                        className="rounded-none border-0 shadow-none"
                                        alturaMaxima={null}
                                        itens={lista}
                                        chave={c => c.id}
                                        nome={c => c.patient_name}
                                        meta={c => (
                                            <>
                                                <span className="block">CPF: {c.cpf || "Sem CPF"} · SUS {c.sus_card || "—"}</span>
                                                <span className="block">{c.phone || "Sem telefone"} · Agendado por {c.receptionist_name || "—"}</span>
                                                {c.encaixe && <span className="mt-1 inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2 py-0.5 font-medium text-red-800"><Siren aria-hidden className="h-3 w-3" /> Encaixe</span>}
                                            </>
                                        )}
                                        colunas={[
                                            { id: "ordem", titulo: "Ordem", celula: c => <span className="text-lg font-semibold text-foreground">{lista.indexOf(c) + 1}º</span> },
                                            { id: "chegada", titulo: "Chegada", className: "col-span-2", celula: c => <ChegadaConsulta consultation={c} compacto /> },
                                        ]}
                                        status={c => statusDe(c.status)}
                                        acoes={c => [
                                            { rotulo: "Editar dados do paciente", icon: Edit, onClick: () => editar(c) },
                                            { rotulo: "Excluir agendamento", icon: Trash2, perigo: true, ocupado: excluindoId === c.id, desabilitado: !!excluindoId, onClick: () => excluir(c) },
                                        ]}
                                        destaque={destaque && lista.some(c => c.id === destaque) ? destaque : null}
                                    />
                                </div>
                            )}
                        </section>
                    )
                })
            )}
            </Bloco>

            <Bloco largura={4} className="md:col-span-12 xl:sticky xl:top-20">
                <PainelLateral icon={ICONES.chamar} titulo="Agora no atendimento" detalhe={`${emAtendimento.length} em atendimento · ${naFila.length} aguardando`} className="xl:static">
                    {emAtendimento.length === 0 ? (
                        <p className="text-sm text-muted-foreground">Ninguém em atendimento neste dia.</p>
                    ) : (
                        emAtendimento.map(c => (
                            <div key={c.id} className="rounded-2xl bg-primary p-4 text-primary-foreground">
                                <p className="text-xl font-semibold break-words">{c.patient_name}</p>
                                <p className="text-sm text-white/85">{nomeMedico(c.doctor_id)}{c.consultorio ? ` · ${c.consultorio}` : ""}</p>
                            </div>
                        ))
                    )}
                    <div>
                        <h3 className="text-sm font-semibold text-foreground mb-2">Aguardando, por chegada</h3>
                        <Listagem
                            rotulo="Fila de espera por ordem de chegada"
                            className="rounded-xl shadow-none"
                            alturaMaxima={null}
                            itens={naFila}
                            chave={c => c.id}
                            nome={c => c.patient_name}
                            meta={c => nomeMedico(c.doctor_id)}
                            colunas={[{ id: "chegada", titulo: "Chegada", celula: c => c.arrival_time ? format(new Date(c.arrival_time), "HH:mm") : "--:--" }]}
                            carregando={isLoading}
                            vazio={{ titulo: "Nenhum paciente na fila.", icon: ICONES.fila }}
                        />
                    </div>
                </PainelLateral>
            </Bloco>
            </Grade>

            <Dialog open={!!emEdicao && !!editForm} onOpenChange={aberto => { if (!aberto) fecharEdicao() }}>
                <DialogContent className="bg-card sm:max-w-lg max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>Editar dados do paciente</DialogTitle>
                        <DialogDescription>{emEdicao?.patient_name}</DialogDescription>
                    </DialogHeader>
                    {emEdicao && editForm && (
                        <form noValidate onSubmit={e => { e.preventDefault(); salvarEdicao(emEdicao) }} className="space-y-4">
                            <label className="block space-y-1.5">
                                <span className="text-sm font-medium text-secondary-foreground">Nome do paciente *</span>
                                <Input autoFocus aria-invalid={erroNome} value={editForm.patient_name} onChange={e => { setErroNome(false); setEditForm(f => f && { ...f, patient_name: e.target.value }) }} className="h-10 uppercase" />
                                {erroNome && <span role="alert" className="block text-xs font-medium text-destructive">Informe o nome do paciente.</span>}
                            </label>
                            {([
                                { campo: "cpf", rotulo: "CPF", ph: "000.000.000-00" },
                                { campo: "sus_card", rotulo: "Cartão SUS", ph: "000 0000 0000 0000" },
                                { campo: "phone", rotulo: "Telefone", ph: "(99) 99999-9999" },
                            ] as const).map(f => (
                                <label key={f.campo} className="block space-y-1.5">
                                    <span className="text-sm font-medium text-secondary-foreground">{f.rotulo}</span>
                                    <Input value={editForm[f.campo] || ""} placeholder={f.ph} onChange={e => setEditForm(prev => prev && { ...prev, [f.campo]: e.target.value })} className="h-10" />
                                </label>
                            ))}
                            <DialogFooter>
                                <Button type="button" variant="outline" onClick={fecharEdicao} disabled={salvandoEdicao}>Cancelar</Button>
                                <BotaoOcupado type="submit" ocupado={salvandoEdicao}>Salvar</BotaoOcupado>
                            </DialogFooter>
                        </form>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    )
}
