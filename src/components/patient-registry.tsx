"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { buscarPaginaPacientes } from "@/lib/pacientes-pagina"
import { useAuth, type Consultation } from "@/lib/auth-context"
import type { Patient } from "@/lib/data"
import { Input } from "@/components/ui/input"
import {
    ArrowDownAZ, CalendarClock, ChevronRight, Clock, Edit, FileText, Fingerprint, History, Loader2, MapPin,
    Phone, Search, Trash2, Users, X, Check, ChevronLeft, ArrowLeft, Home, IdCard, UserRound,
} from "lucide-react"
import { differenceInYears, format, isValid, parse, parseISO } from "date-fns"
import { ptBR } from "date-fns/locale"
import { avisar, confirmar } from "@/lib/feedback"
import { cn } from "@/lib/utils"

// Cadastro de pacientes da recepção de consultas: busca, ficha lateral com
// dados, edição e histórico de consultas do paciente.

const POR_PAGINA = 25

type Ordem = "recentes" | "nome"

const semAcento = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
const digitos = (t?: string | null) => (t || "").replace(/\D/g, "")

// Datas de nascimento vêm como "dd/mm/aaaa" ou "aaaa-mm-dd"
function nascimento(d?: string | null): Date | null {
    if (!d) return null
    const t = d.trim()
    const dt = /^\d{4}-\d{2}-\d{2}/.test(t) ? parseISO(t.slice(0, 10)) : parse(t.replace(/\./g, "/"), "dd/MM/yyyy", new Date())
    return isValid(dt) ? dt : null
}

function idade(d?: string | null) {
    const dt = nascimento(d)
    return dt ? differenceInYears(new Date(), dt) : null
}

function iniciais(nome: string) {
    const p = nome.trim().split(/\s+/).filter(Boolean)
    if (!p.length) return "?"
    return ((p[0][0] || "") + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase()
}

const STATUS_COR: Record<string, string> = {
    Agendado: "bg-blue-50 text-blue-700",
    Presente: "bg-amber-50 text-amber-700",
    "Em Atendimento": "bg-violet-50 text-violet-700",
    Atendido: "bg-emerald-50 text-emerald-700",
    Alta: "bg-emerald-50 text-emerald-700",
    Falta: "bg-red-50 text-red-700",
}

export function PatientRegistry() {
    const { consultations, doctors, updatePatient, deletePatient } = useAuth()
    const [busca, setBusca] = useState("")
    const [termo, setTermo] = useState("")          // busca já "assentada" (evita uma requisição por tecla)
    const [ordem, setOrdem] = useState<Ordem>("nome") // ordem alfabética por padrão
    const [pagina, setPagina] = useState(0)
    const [linhas, setLinhas] = useState<Patient[]>([])
    const [total, setTotal] = useState(0)
    const [carregando, setCarregando] = useState(true)
    const [erro, setErro] = useState(false)
    const [recarga, setRecarga] = useState(0)
    const [abertoPac, setAbertoPac] = useState<Patient | null>(null)
    const seq = useRef(0)

    useEffect(() => { const t = setTimeout(() => setTermo(busca), 350); return () => clearTimeout(t) }, [busca])
    useEffect(() => { setPagina(0) }, [termo, ordem])

    // Só a página atual vem do banco
    useEffect(() => {
        const id = ++seq.current
        setCarregando(true); setErro(false)
        buscarPaginaPacientes({ termo, ordem, pagina, porPagina: POR_PAGINA })
            .then(r => {
                if (id !== seq.current) return
                if (r.linhas.length === 0 && pagina > 0) { setPagina(pagina - 1); return } // última página esvaziou
                setLinhas(r.linhas); setTotal(r.total); setCarregando(false)
            })
            .catch(() => { if (id === seq.current) { setErro(true); setCarregando(false) } })
    }, [termo, ordem, pagina, recarga])

    // Consultas de cada paciente: pelo vínculo (patient_id) ou pelo CPF
    const consultasDe = useMemo(() => {
        const porId = new Map<string, Consultation[]>()
        const porCpf = new Map<string, Consultation[]>()
        for (const c of consultations) {
            if (c.patient_id != null) porId.set(String(c.patient_id), [...(porId.get(String(c.patient_id)) || []), c])
            const cpf = digitos(c.cpf)
            if (cpf.length >= 11) porCpf.set(cpf, [...(porCpf.get(cpf) || []), c])
        }
        return (p: Patient) => {
            const vistos = new Map<string, Consultation>()
            for (const c of [...(porId.get(String(p.id)) || []), ...(porCpf.get(digitos(p.cpf)) || [])]) vistos.set(c.id, c)
            return [...vistos.values()].sort((a, b) => b.date.localeCompare(a.date))
        }
    }, [consultations])

    const visiveis = linhas
    const totalPaginas = Math.max(1, Math.ceil(total / POR_PAGINA))
    const aberto = abertoPac ? linhas.find(p => p.id === abertoPac.id) || abertoPac : null
    const hoje = format(new Date(), "yyyy-MM-dd")

    const excluir = async (p: Patient) => {
        const ok = await confirmar({
            mensagem: `Excluir o cadastro de ${p.paciente}? O registro de internação ligado a este cadastro também será apagado. Esta ação não pode ser desfeita.`,
            confirmarTexto: "Excluir cadastro",
        })
        if (!ok) return
        await deletePatient(p.id)
        setAbertoPac(null); setRecarga(n => n + 1)
        avisar("Cadastro excluído.", "sucesso")
    }

    // Paciente aberto: página própria, no lugar da lista
    if (aberto) {
        return (
            <FichaPaciente
                paciente={aberto}
                consultas={consultasDe(aberto)}
                nomeMedico={(id) => doctors.find(d => String(d.id) === String(id))?.name || "—"}
                fechar={() => setAbertoPac(null)}
                salvar={async (p) => { const r = await updatePatient(p); if (r.success) setRecarga(n => n + 1); return r }}
                excluir={excluir}
            />
        )
    }

    return (
        <div className="space-y-5">
            {/* Barra de busca */}
            <section className="rounded-3xl bg-card border border-border/60 shadow-card p-4 flex flex-col md:flex-row gap-3 md:items-center">
                <div className="relative flex-1">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                        placeholder="Buscar por nome, CPF, cartão SUS ou telefone"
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
                <div className="flex items-center gap-3">
                    <div className="inline-flex p-1 rounded-xl bg-accent/40 border border-border/50" role="radiogroup" aria-label="Ordenar">
                        {([
                            { v: "recentes", rotulo: "Recentes", icone: Clock },
                            { v: "nome", rotulo: "A–Z", icone: ArrowDownAZ },
                        ] as const).map(o => (
                            <button
                                key={o.v}
                                role="radio"
                                aria-checked={ordem === o.v}
                                onClick={() => setOrdem(o.v)}
                                className={cn(
                                    "h-9 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all",
                                    ordem === o.v ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                                )}
                            >
                                <o.icone className="h-3.5 w-3.5" /> {o.rotulo}
                            </button>
                        ))}
                    </div>
                    <span className="text-sm text-muted-foreground whitespace-nowrap tabular-nums">
                        <span className="font-bold text-foreground">{total.toLocaleString("pt-BR")}</span> {total === 1 ? "paciente" : "pacientes"}
                    </span>
                </div>
            </section>

            {erro && <p className="text-sm font-semibold text-red-600 px-1">Não foi possível carregar os pacientes. <button className="underline" onClick={() => setRecarga(n => n + 1)}>Tentar de novo</button></p>}
            {carregando && linhas.length === 0 && !erro && (
                <div className="flex items-center justify-center gap-2 py-20 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" /> Carregando pacientes...</div>
            )}

            {/* Lista */}
            {!carregando && linhas.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 px-6 rounded-3xl border border-dashed border-border/60 bg-card/40 text-center">
                    <div className="h-14 w-14 rounded-2xl bg-accent/60 grid place-items-center mb-4">
                        <Users className="h-6 w-6 text-muted-foreground" />
                    </div>
                    <p className="font-semibold text-foreground">Nenhum paciente encontrado</p>
                    <p className="text-sm text-muted-foreground mt-1">Confira a grafia ou busque pelo CPF.</p>
                </div>
            ) : (
                <section className="rounded-3xl bg-card border border-border/60 shadow-card overflow-hidden">
                    <div className="hidden lg:grid grid-cols-[minmax(0,2.2fr)_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1.3fr)_2rem] gap-4 px-5 py-3 border-b border-border/50 bg-accent/20 text-[11px] font-semibold text-muted-foreground">
                        <span>Paciente</span>
                        <span>Documentos</span>
                        <span>Contato</span>
                        <span>Consultas</span>
                        <span />
                    </div>
                    <ul className="divide-y divide-border/40">
                        {visiveis.map(p => {
                            const anos = idade(p.dataNascimento)
                            const cs = consultasDe(p)
                            const proxima = cs.filter(c => c.date >= hoje && c.status === "Agendado").sort((a, b) => a.date.localeCompare(b.date))[0]
                            const ultima = cs.find(c => c.date < hoje)
                            return (
                                <li key={p.id}>
                                    <button
                                        onClick={() => setAbertoPac(p)}
                                        className="group w-full text-left grid grid-cols-1 lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1.3fr)_2rem] gap-x-4 gap-y-2 items-center px-5 py-3.5 hover:bg-accent/30 transition-colors"
                                    >
                                        <span className="flex items-center gap-3 min-w-0">
                                            <span className="h-10 w-10 shrink-0 rounded-full bg-primary/10 text-primary grid place-items-center text-xs font-bold group-hover:bg-primary group-hover:text-white transition-colors">
                                                {iniciais(p.paciente)}
                                            </span>
                                            <span className="min-w-0">
                                                <span className="block truncate text-sm font-bold text-foreground uppercase">{p.paciente}</span>
                                                <span className="block text-xs text-muted-foreground">
                                                    {anos !== null ? `${anos} anos` : "Idade não informada"}
                                                    {p.cidadeOrigem && <> · {p.cidadeOrigem}</>}
                                                </span>
                                            </span>
                                        </span>
                                        <span className="text-xs text-muted-foreground space-y-0.5 pl-13 lg:pl-0">
                                            <span className="flex items-center gap-1.5"><Fingerprint className="h-3.5 w-3.5 shrink-0" /><span className="font-mono truncate">{p.cpf || "Sem CPF"}</span></span>
                                            <span className="flex items-center gap-1.5"><FileText className="h-3.5 w-3.5 shrink-0" /><span className="font-mono truncate">{p.sus ? `SUS ${p.sus}` : "Sem cartão SUS"}</span></span>
                                        </span>
                                        <span className="text-xs text-foreground/80 flex items-center gap-1.5 pl-13 lg:pl-0">
                                            <Phone className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                                            <span className="truncate">{p.telefone || <span className="text-muted-foreground">Sem telefone</span>}</span>
                                        </span>
                                        <span className="text-xs pl-13 lg:pl-0">
                                            {proxima ? (
                                                <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-blue-50 text-blue-700 font-semibold">
                                                    <CalendarClock className="h-3.5 w-3.5" />
                                                    Próxima {format(parseISO(proxima.date), "dd/MM")}
                                                </span>
                                            ) : cs.length > 0 ? (
                                                <span className="text-muted-foreground">
                                                    <span className="font-semibold text-foreground">{cs.length}</span> {cs.length === 1 ? "consulta" : "consultas"}
                                                    {ultima && <> · última {format(parseISO(ultima.date), "dd/MM/yy")}</>}
                                                </span>
                                            ) : (
                                                <span className="text-muted-foreground">Nenhuma consulta</span>
                                            )}
                                        </span>
                                        <ChevronRight className="hidden lg:block h-4 w-4 text-muted-foreground/50 group-hover:text-primary group-hover:translate-x-0.5 transition-all justify-self-end" />
                                    </button>
                                </li>
                            )
                        })}
                    </ul>
                    <div className="p-3 border-t border-border/50 flex flex-col sm:flex-row items-center justify-between gap-3">
                        <span className="text-xs text-muted-foreground tabular-nums">
                            {carregando ? "Carregando..." : `Mostrando ${(pagina * POR_PAGINA + 1).toLocaleString("pt-BR")}–${Math.min((pagina + 1) * POR_PAGINA, total).toLocaleString("pt-BR")} de ${total.toLocaleString("pt-BR")}`}
                        </span>
                        <div className="flex items-center gap-1.5">
                            <button onClick={() => setPagina(n => Math.max(0, n - 1))} disabled={pagina === 0 || carregando} className="h-9 px-3 rounded-lg text-sm font-semibold inline-flex items-center gap-1 text-foreground hover:bg-accent disabled:opacity-40 disabled:hover:bg-transparent">
                                <ChevronLeft className="h-4 w-4" /> Anterior
                            </button>
                            <span className="px-2 text-sm text-muted-foreground tabular-nums">Página <b className="text-foreground">{pagina + 1}</b> de {totalPaginas.toLocaleString("pt-BR")}</span>
                            <button onClick={() => setPagina(n => Math.min(totalPaginas - 1, n + 1))} disabled={pagina >= totalPaginas - 1 || carregando} className="h-9 px-3 rounded-lg text-sm font-semibold inline-flex items-center gap-1 text-foreground hover:bg-accent disabled:opacity-40 disabled:hover:bg-transparent">
                                Próxima <ChevronRight className="h-4 w-4" />
                            </button>
                        </div>
                    </div>
                </section>
            )}

        </div>
    )
}

type CampoFicha = { chave: keyof Patient; rotulo: string; icone: React.ElementType; ph: string; mono?: boolean; maiusculo?: boolean; largo?: boolean }

const GRUPOS_FICHA: { titulo: string; icone: React.ElementType; campos: CampoFicha[] }[] = [
    {
        titulo: "Identificação e contato", icone: IdCard,
        campos: [
            { chave: "cpf", rotulo: "CPF", icone: Fingerprint, ph: "000.000.000-00", mono: true },
            { chave: "sus", rotulo: "Cartão SUS", icone: FileText, ph: "000 0000 0000 0000", mono: true },
            { chave: "rg", rotulo: "RG", icone: IdCard, ph: "RG", mono: true },
            { chave: "telefone", rotulo: "Telefone", icone: Phone, ph: "(99) 99999-9999" },
            { chave: "dataNascimento", rotulo: "Nascimento", icone: CalendarClock, ph: "dd/mm/aaaa" },
            { chave: "sexo", rotulo: "Sexo", icone: UserRound, ph: "Sexo", maiusculo: true },
            { chave: "mae", rotulo: "Mãe", icone: UserRound, ph: "Nome da mãe", maiusculo: true, largo: true },
            { chave: "pai", rotulo: "Pai", icone: UserRound, ph: "Nome do pai", maiusculo: true, largo: true },
        ],
    },
    {
        titulo: "Origem e endereço", icone: MapPin,
        campos: [
            { chave: "cidadeOrigem", rotulo: "Município", icone: MapPin, ph: "Município", maiusculo: true },
            { chave: "procedencia", rotulo: "Procedência", icone: Home, ph: "Unidade de origem", maiusculo: true },
            { chave: "endereco", rotulo: "Endereço", icone: Home, ph: "Rua e número", maiusculo: true, largo: true },
            { chave: "bairro", rotulo: "Bairro", icone: Home, ph: "Bairro", maiusculo: true },
            { chave: "cep", rotulo: "CEP", icone: Home, ph: "00000-000", mono: true },
        ],
    },
]

function FichaPaciente({
    paciente, consultas, nomeMedico, fechar, salvar, excluir,
}: {
    paciente: Patient
    consultas: Consultation[]
    nomeMedico: (id: string) => string
    fechar: () => void
    salvar: (p: Patient) => Promise<{ success: boolean; message: string }>
    excluir: (p: Patient) => void
}) {
    const [editando, setEditando] = useState(false)
    const [form, setForm] = useState<Patient>({ ...paciente })
    const [salvando, setSalvando] = useState(false)

    useEffect(() => { setEditando(false); setForm({ ...paciente }) }, [paciente.id]) // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => { window.scrollTo({ top: 0 }) }, [paciente.id])

    const gravar = async () => {
        if (!form.paciente.trim()) { avisar("Informe o nome do paciente.", "aviso"); return }
        setSalvando(true)
        try {
            const r = await salvar(form)
            if (r.success) { setEditando(false); avisar("Cadastro atualizado.", "sucesso") }
            else avisar(r.message, "erro")
        } catch {
            avisar("Não foi possível salvar. Verifique a conexão e tente de novo.", "erro")
        } finally {
            setSalvando(false)
        }
    }

    const p = editando ? form : paciente
    const anos = idade(paciente.dataNascimento)
    const nasc = nascimento(paciente.dataNascimento)
    const hoje = format(new Date(), "yyyy-MM-dd")
    const proxima = consultas.filter(c => c.date >= hoje && c.status === "Agendado").sort((a, b) => a.date.localeCompare(b.date))[0]
    const ultima = consultas.find(c => c.date < hoje)
    const dia = (d: string) => format(parseISO(d), "dd/MM/yyyy")

    return (
        <div className="space-y-5 animate-in fade-in duration-200">
            <button onClick={fechar} className="h-10 pl-2.5 pr-4 rounded-xl text-sm font-semibold text-muted-foreground hover:text-foreground hover:bg-accent inline-flex items-center gap-1.5 transition-colors">
                <ArrowLeft className="h-4 w-4" /> Voltar para a lista
            </button>

            {/* Cabeçalho */}
            <section className="rounded-3xl overflow-hidden shadow-card bg-gradient-to-br from-teal-700 via-teal-600 to-emerald-500 text-white">
                <div className="p-6 md:p-8 flex flex-col md:flex-row md:items-center gap-5">
                    <span className="h-20 w-20 shrink-0 rounded-3xl bg-white/20 ring-1 ring-white/40 backdrop-blur grid place-items-center text-3xl font-bold">
                        {iniciais(paciente.paciente)}
                    </span>
                    <div className="flex-1 min-w-0">
                        {editando ? (
                            <Input autoFocus value={form.paciente} onChange={e => setForm(f => ({ ...f, paciente: e.target.value.toUpperCase() }))} className="h-12 rounded-xl text-lg font-bold uppercase max-w-xl !bg-white text-slate-900" />
                        ) : (
                            <h2 className="text-2xl md:text-3xl font-bold uppercase leading-tight break-words">{paciente.paciente}</h2>
                        )}
                        <div className="mt-3 flex flex-wrap gap-2">
                            {[
                                anos !== null ? `${anos} anos` : "Idade não informada",
                                nasc ? `Nasc. ${format(nasc, "dd/MM/yyyy")}` : null,
                                paciente.cidadeOrigem || null,
                                paciente.prontuario ? `Prontuário ${paciente.prontuario}` : null,
                            ].filter(Boolean).map(t => (
                                <span key={t} className="px-3 py-1 rounded-full bg-white/15 ring-1 ring-white/25 text-xs font-semibold">{t}</span>
                            ))}
                        </div>
                    </div>
                    <div className="flex gap-2 shrink-0">
                        {!editando ? (
                            <button onClick={() => setEditando(true)} className="h-11 px-5 rounded-xl text-sm font-semibold text-teal-800 bg-white hover:bg-teal-50 inline-flex items-center gap-2 shadow-sm">
                                <Edit className="h-4 w-4" /> Editar cadastro
                            </button>
                        ) : (
                            <>
                                <button onClick={() => { setEditando(false); setForm({ ...paciente }) }} className="h-11 px-5 rounded-xl text-sm font-semibold text-white border border-white/50 hover:bg-white/10">Cancelar</button>
                                <button onClick={gravar} disabled={salvando} className="h-11 px-5 rounded-xl text-sm font-semibold text-teal-800 bg-white hover:bg-teal-50 inline-flex items-center gap-2 shadow-sm disabled:opacity-60">
                                    {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Salvar alterações
                                </button>
                            </>
                        )}
                    </div>
                </div>
                <div className="grid grid-cols-3 divide-x divide-white/20 border-t border-white/20 bg-black/10">
                    {[
                        { r: "Consultas (90 dias)", v: String(consultas.length) },
                        { r: "Próxima consulta", v: proxima ? dia(proxima.date) : "Nenhuma" },
                        { r: "Última consulta", v: ultima ? dia(ultima.date) : "Nenhuma" },
                    ].map(x => (
                        <div key={x.r} className="px-5 md:px-8 py-3.5">
                            <p className="text-[11px] font-semibold text-white/70 uppercase tracking-wide">{x.r}</p>
                            <p className="text-lg font-bold tabular-nums">{x.v}</p>
                        </div>
                    ))}
                </div>
            </section>

            <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] gap-5 items-start">
                {/* Dados */}
                <div className="space-y-5">
                    {GRUPOS_FICHA.map(g => (
                        <section key={g.titulo} className="rounded-3xl bg-card border border-border/60 shadow-card p-6">
                            <h3 className="text-xs font-bold uppercase tracking-wider text-teal-700 flex items-center gap-2 mb-4">
                                <g.icone className="h-4 w-4" /> {g.titulo}
                            </h3>
                            <dl className={cn("grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6", editando ? "gap-y-4" : "gap-y-0")}>
                                {g.campos.map(c => (
                                    <div key={c.chave} className={cn("min-w-0", c.largo && "sm:col-span-2 lg:col-span-3", !editando && "py-3 border-b border-border/40")}>
                                        <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground mb-1 flex items-center gap-1.5">
                                            <c.icone className="h-3.5 w-3.5" /> {c.rotulo}
                                        </dt>
                                        <dd>
                                            {editando ? (
                                                <Input
                                                    value={String(form[c.chave] ?? "")}
                                                    placeholder={c.ph}
                                                    onChange={e => setForm(f => ({ ...f, [c.chave]: c.maiusculo ? e.target.value.toUpperCase() : e.target.value }))}
                                                    onKeyDown={e => { if (e.key === "Enter") gravar() }}
                                                    className="h-11 rounded-xl !bg-white border border-slate-300 shadow-sm"
                                                />
                                            ) : (
                                                <span className={cn("block text-[15px] break-words", p[c.chave] ? "font-semibold text-foreground" : "text-muted-foreground/60", c.mono && "font-mono")}>
                                                    {String(p[c.chave] || "—")}
                                                </span>
                                            )}
                                        </dd>
                                    </div>
                                ))}
                            </dl>
                        </section>
                    ))}
                </div>

                {/* Consultas */}
                <div className="space-y-5">
                    <section className="rounded-3xl bg-card border border-border/60 shadow-card p-6">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-teal-700 flex items-center gap-2 mb-4">
                            <History className="h-4 w-4" /> Histórico de consultas
                        </h3>
                        {consultas.length === 0 ? (
                            <p className="text-sm text-muted-foreground rounded-2xl border border-dashed border-border/60 py-8 text-center">Nenhuma consulta nos últimos 90 dias.</p>
                        ) : (
                            <ol className="relative space-y-2.5 before:absolute before:left-[11px] before:top-2 before:bottom-2 before:w-px before:bg-border">
                                {consultas.map(c => (
                                    <li key={c.id} className="relative flex items-start gap-3">
                                        <span className="relative z-10 mt-4 h-[9px] w-[9px] ml-[7px] rounded-full bg-primary ring-4 ring-card" />
                                        <div className="flex-1 min-w-0 rounded-2xl border border-border/50 bg-accent/20 px-3.5 py-3">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-sm font-semibold text-foreground capitalize">{format(parseISO(c.date), "EEE, dd/MM/yyyy", { locale: ptBR })}</span>
                                                <span className={cn("text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0", STATUS_COR[c.status] || "bg-slate-100 text-slate-600")}>
                                                    {c.status === "Presente" ? "Aguardando" : c.status}
                                                </span>
                                            </div>
                                            <p className="text-xs text-muted-foreground mt-1 truncate">
                                                {nomeMedico(c.doctor_id)}
                                                {c.tipo_consulta && <> · {c.tipo_consulta}</>}
                                                {c.destination && c.destination !== "Falta" && <> · desfecho: {c.destination}</>}
                                            </p>
                                        </div>
                                    </li>
                                ))}
                            </ol>
                        )}
                    </section>

                    <section className="rounded-3xl bg-card border border-red-200/70 p-5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                            <p className="text-sm font-bold text-foreground">Excluir cadastro</p>
                            <p className="text-xs text-muted-foreground">Apaga também o registro de internação ligado.</p>
                        </div>
                        <button onClick={() => excluir(paciente)} className="h-10 px-4 rounded-xl text-sm font-semibold text-red-600 border border-red-200 hover:bg-red-50 inline-flex items-center gap-2 shrink-0">
                            <Trash2 className="h-4 w-4" /> Excluir
                        </button>
                    </section>
                </div>
            </div>
        </div>
    )
}
