"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { buscarPaginaPacientes } from "@/lib/pacientes-pagina"
import { useAuth, type Consultation } from "@/lib/auth-context"
import type { Patient } from "@/lib/data"
import { Input } from "@/components/ui/input"
import {
    ArrowDownAZ, CalendarClock, Clock, Edit, FileText, Fingerprint, History, MapPin,
    Phone, Search, Trash2, X, Check, ArrowLeft, Home, IdCard, UserRound,
} from "lucide-react"
import { differenceInYears, format, isValid, parse, parseISO } from "date-fns"
import { ptBR } from "date-fns/locale"
import { avisar, confirmar } from "@/lib/feedback"
import { cn } from "@/lib/utils"
import { Grade, Bloco, ICONES } from "@/components/pagina"
import { Listagem, SeloStatus, BotaoOcupado, useDestaque } from "@/components/listagem"
import { Button } from "@/components/ui/button"
import { Kpi, Secao } from "@/components/central-dashboards/ui"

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

const STATUS_COR: Record<string, string> = {
    Agendado: "bg-muted text-foreground",
    Presente: "bg-amber-50 text-amber-700",
    "Em Atendimento": "bg-muted text-foreground",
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
    const [excluindo, setExcluindo] = useState(false)
    const [destaque, destacar] = useDestaque()
    const alterado = useRef<Patient["id"] | null>(null) // destacado ao voltar para a lista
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
        setExcluindo(true)
        try {
            // Sem aviso de sucesso: deletePatient não informa se o banco recusou a exclusão
            await deletePatient(p.id)
            alterado.current = null
            setAbertoPac(null); setRecarga(n => n + 1)
        } finally {
            setExcluindo(false)
        }
    }

    const voltar = () => {
        setAbertoPac(null)
        if (alterado.current !== null) destacar(alterado.current)
        alterado.current = null
    }

    const proximas = useMemo(() => consultations
        .filter(c => c.status === "Agendado" && c.date >= hoje)
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(0, 6), [consultations, hoje])

    // Paciente aberto: página própria, no lugar da lista
    if (aberto) {
        return (
            <FichaPaciente
                paciente={aberto}
                consultas={consultasDe(aberto)}
                nomeMedico={(id) => doctors.find(d => String(d.id) === String(id))?.name || "—"}
                fechar={voltar}
                excluindo={excluindo}
                salvar={async (p) => { const r = await updatePatient(p); if (r.success) { alterado.current = p.id; setRecarga(n => n + 1) } return r }}
                excluir={excluir}
            />
        )
    }

    return (
        <Grade>
            <Bloco largura={9}>
                <div className="overflow-hidden rounded-3xl bg-card">
                    <div className="flex flex-wrap items-center gap-3 p-4">
                        <h2 className="text-base font-semibold text-foreground">Cadastro de pacientes</h2>
                        <div className="ml-auto flex gap-1.5" role="radiogroup" aria-label="Ordenar">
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
                                        "h-9 px-4 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                                        ordem === o.v ? "bg-primary text-primary-foreground" : "bg-muted text-foreground hover:bg-brand-soft",
                                    )}
                                >
                                    <o.icone className="h-3.5 w-3.5" /> {o.rotulo}
                                </button>
                            ))}
                        </div>
                        <div className="relative w-full min-w-0">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="Buscar por nome, CPF, cartão SUS ou telefone"
                                aria-label="Buscar paciente"
                                className="pl-11 pr-10 rounded-full h-11 bg-muted"
                                value={busca}
                                onChange={e => setBusca(e.target.value)}
                            />
                            {busca && (
                                <button onClick={() => setBusca("")} aria-label="Limpar busca" className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full text-muted-foreground hover:text-foreground">
                                    <X className="h-4 w-4" />
                                </button>
                            )}
                        </div>
                    </div>
                    <Listagem<Patient>
                        className="rounded-none border-0 border-t"
                        rotulo="Pacientes"
                        itens={visiveis}
                        chave={p => String(p.id)}
                        nome={p => p.paciente || "Sem nome"}
                        meta={p => {
                            const anos = idade(p.dataNascimento)
                            return anos !== null ? `${anos} anos` : "Idade não informada"
                        }}
                        colunas={[
                            { id: "cpf", titulo: "CPF", celula: p => p.cpf ? <span className="font-mono whitespace-nowrap">{p.cpf}</span> : <span className="text-muted-foreground">Sem CPF</span> },
                            { id: "sus", titulo: "Cartão SUS", prioridade: 2, celula: p => p.sus ? <span className="font-mono">{p.sus}</span> : <span className="text-muted-foreground">Sem cartão SUS</span> },
                            { id: "telefone", titulo: "Telefone", celula: p => p.telefone || <span className="text-muted-foreground">Sem telefone</span> },
                            { id: "cidade", titulo: "Município", prioridade: 2, celula: p => p.cidadeOrigem || <span className="text-muted-foreground">-</span> },
                            {
                                id: "consultas", titulo: "Consultas",
                                celula: p => {
                                    const cs = consultasDe(p)
                                    const proxima = cs.filter(c => c.date >= hoje && c.status === "Agendado").sort((a, b) => a.date.localeCompare(b.date))[0]
                                    const ultima = cs.find(c => c.date < hoje)
                                    if (proxima) return <SeloStatus rotulo={`Próxima ${format(parseISO(proxima.date), "dd/MM")}`} tom="info" />
                                    if (!cs.length) return <span className="text-muted-foreground">Nenhuma consulta</span>
                                    return (
                                        <span className="text-muted-foreground">
                                            <span className="font-semibold text-foreground">{cs.length}</span> {cs.length === 1 ? "consulta" : "consultas"}
                                            {ultima && <> · última {format(parseISO(ultima.date), "dd/MM/yy")}</>}
                                        </span>
                                    )
                                },
                            },
                        ]}
                        acoes={p => [{ rotulo: "Abrir ficha", icon: ICONES.ver, onClick: () => setAbertoPac(p) }]}
                        onAbrir={setAbertoPac}
                        destaque={destaque}
                        paginacao={{ pagina: pagina + 1, porPagina: POR_PAGINA, total, onPagina: n => { if (!carregando) setPagina(n - 1) } }}
                        carregando={carregando}
                        atualizando={busca !== termo}
                        erro={erro}
                        onTentarNovamente={() => setRecarga(n => n + 1)}
                        vazio={{
                            icon: ICONES.pacientes,
                            titulo: "Nenhum paciente encontrado",
                            dica: termo ? "Confira a grafia ou busque pelo CPF." : "Ainda não há pacientes cadastrados.",
                            filtros: termo ? [`Busca: ${termo}`] : [],
                            acao: termo ? { rotulo: "Limpar busca", onClick: () => { setBusca(""); setTermo("") } } : undefined,
                        }}
                    />
                </div>
            </Bloco>

            <Bloco largura={3} className="sm:col-span-12 xl:col-span-3">
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
                    <div className="flex items-center gap-3 rounded-2xl bg-primary p-3 text-primary-foreground">
                        <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-primary"><ICONES.pacientes className="h-5 w-5" /></span>
                        <p className="text-xl font-semibold leading-none tracking-tight tabular-nums">{carregando && linhas.length === 0 ? "…" : total.toLocaleString("pt-BR")}</p>
                        <p className="text-xs font-medium">{termo ? "na busca" : total === 1 ? "paciente" : "pacientes"}</p>
                    </div>
                    <section aria-labelledby="titulo-proximas" className="min-w-0 rounded-3xl bg-card p-4">
                        <h2 id="titulo-proximas" className="mb-3 px-1 text-base font-semibold text-foreground">Próximas consultas</h2>
                        {proximas.length === 0 ? (
                            <p className="py-4 text-center text-sm text-muted-foreground">Nenhuma consulta agendada.</p>
                        ) : (
                            <ul className="space-y-2">
                                {proximas.map(c => (
                                    <li key={c.id}>
                                        <button type="button" onClick={() => setBusca(c.patient_name || "")} title="Buscar este paciente"
                                            className="flex w-full min-w-0 items-center gap-3 rounded-2xl bg-muted p-2 pr-3 text-left outline-none transition-colors hover:bg-brand-soft focus-visible:ring-2 focus-visible:ring-ring">
                                            <span className="shrink-0 rounded-full bg-card px-2.5 py-2 text-xs font-semibold tabular-nums text-brand-strong">{format(parseISO(c.date), "dd/MM")}</span>
                                            <span className="min-w-0 flex-1 truncate text-sm font-medium">{c.patient_name}</span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>
                </div>
            </Bloco>
        </Grade>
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
    paciente, consultas, nomeMedico, fechar, salvar, excluir, excluindo,
}: {
    paciente: Patient
    consultas: Consultation[]
    nomeMedico: (id: string) => string
    fechar: () => void
    salvar: (p: Patient) => Promise<{ success: boolean; message: string }>
    excluir: (p: Patient) => void
    excluindo: boolean
}) {
    const [editando, setEditando] = useState(false)
    const [form, setForm] = useState<Patient>({ ...paciente })
    const [salvando, setSalvando] = useState(false)

    useEffect(() => { setEditando(false); setForm({ ...paciente }) }, [paciente.id]) // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => { window.scrollTo({ top: 0 }) }, [paciente.id])

    const gravar = async () => {
        if (salvando) return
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
        <div className="space-y-5">
            <button onClick={fechar} className="h-10 pl-3 pr-4 rounded-full bg-card text-sm font-semibold text-muted-foreground hover:text-foreground hover:bg-accent inline-flex items-center gap-1.5 transition-colors">
                <ArrowLeft className="h-4 w-4" /> Voltar para a lista
            </button>

            <Grade className="items-stretch">
                <Bloco largura={5} className="xl:col-span-5">
                    <section aria-label={paciente.paciente} className="h-full space-y-3 rounded-3xl bg-card p-5">
                        {editando ? (
                            <div>
                                <Input autoFocus aria-label="Nome do paciente" aria-invalid={!form.paciente.trim()} aria-describedby={!form.paciente.trim() ? "erro-nome-ficha" : undefined} value={form.paciente} onChange={e => setForm(f => ({ ...f, paciente: e.target.value.toUpperCase() }))} className="h-10 rounded-full font-semibold" />
                                {!form.paciente.trim() && <p id="erro-nome-ficha" role="alert" className="mt-1 text-xs font-medium text-destructive">Informe o nome do paciente.</p>}
                            </div>
                        ) : (
                            <h2 className="text-2xl font-semibold leading-tight break-words">{paciente.paciente}</h2>
                        )}
                        <div className="flex flex-wrap gap-2">
                            {[
                                anos !== null ? `${anos} anos` : "Idade não informada",
                                nasc ? `Nasc. ${format(nasc, "dd/MM/yyyy")}` : null,
                                paciente.cidadeOrigem || null,
                                paciente.prontuario ? `Prontuário ${paciente.prontuario}` : null,
                            ].filter(Boolean).map(t => (
                                <span key={t} className="px-3 py-1 rounded-full bg-muted text-xs font-medium">{t}</span>
                            ))}
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {!editando ? (
                                <Button onClick={() => setEditando(true)} className="rounded-full">
                                    <Edit aria-hidden className="h-4 w-4" /> Editar cadastro
                                </Button>
                            ) : (
                                <>
                                    <Button variant="outline" className="rounded-full" disabled={salvando} onClick={() => { setEditando(false); setForm({ ...paciente }) }}>Cancelar</Button>
                                    <BotaoOcupado className="rounded-full" ocupado={salvando} onClick={gravar}><Check aria-hidden className="h-4 w-4" /> Salvar alterações</BotaoOcupado>
                                </>
                            )}
                        </div>
                    </section>
                </Bloco>

                <Bloco largura={7} className="xl:col-span-7">
                    <div className="grid h-full grid-cols-2 gap-4 sm:grid-cols-[1.4fr_1fr_1fr]">
                        <Kpi titulo="Próxima consulta" valor={proxima ? dia(proxima.date) : "Nenhuma"} icon={ICONES.agenda} tom="slate" destaque className="col-span-2 sm:col-span-1 [&_p.tabular-nums]:text-2xl" />
                        <Kpi titulo="Última consulta" valor={ultima ? dia(ultima.date) : "Nenhuma"} icon={ICONES.historico} tom="slate" className="[&_p.tabular-nums]:text-xl" />
                        <Kpi titulo="Consultas (90 dias)" valor={consultas.length} icon={ICONES.consulta} tom="slate" />
                    </div>
                </Bloco>
            </Grade>

            <Grade>
                <Bloco largura={8}>
                    {GRUPOS_FICHA.map(g => (
                        <Secao key={g.titulo} icon={g.icone} titulo={g.titulo}>
                            <dl className={cn("grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6", editando ? "gap-y-4" : "gap-y-0")}>
                                {g.campos.map(c => (
                                    <div key={c.chave} className={cn("min-w-0", c.largo && "sm:col-span-2 lg:col-span-3", !editando && "py-3 border-b border-border")}>
                                        <dt className="text-xs font-semibold text-muted-foreground mb-1 flex items-center gap-1.5">
                                            <c.icone className="h-3.5 w-3.5" /> {c.rotulo}
                                        </dt>
                                        <dd>
                                            {editando ? (
                                                <Input
                                                    value={String(form[c.chave] ?? "")}
                                                    placeholder={c.ph}
                                                    onChange={e => setForm(f => ({ ...f, [c.chave]: c.maiusculo ? e.target.value.toUpperCase() : e.target.value }))}
                                                    onKeyDown={e => { if (e.key === "Enter") gravar() }}
                                                    className="h-10 rounded-lg"
                                                />
                                            ) : (
                                                <span className={cn("block text-sm break-words", p[c.chave] ? "font-semibold text-foreground" : "text-muted-foreground", c.mono && "font-mono")}>
                                                    {String(p[c.chave] || "—")}
                                                </span>
                                            )}
                                        </dd>
                                    </div>
                                ))}
                            </dl>
                        </Secao>
                    ))}
                </Bloco>

                {/* Consultas: lista lateral compacta */}
                <Bloco largura={4} className="md:col-span-12 xl:col-span-4">
                    <section className="rounded-3xl bg-card p-5">
                        <h3 className="text-base font-semibold text-foreground flex items-center gap-2 mb-4">
                            <History className="h-4 w-4" /> Histórico de consultas
                        </h3>
                        {consultas.length === 0 ? (
                            <p className="text-sm text-muted-foreground rounded-lg border border-dashed border-border py-8 text-center">Nenhuma consulta nos últimos 90 dias.</p>
                        ) : (
                            <ol className="relative max-h-[32rem] overflow-y-auto space-y-2.5 before:absolute before:left-[11px] before:top-2 before:bottom-2 before:w-px before:bg-border">
                                {consultas.map(c => (
                                    <li key={c.id} className="relative flex items-start gap-3">
                                        <span className="relative z-10 mt-4 h-[9px] w-[9px] ml-[7px] rounded-full bg-primary ring-4 ring-card" />
                                        <div className="flex-1 min-w-0 rounded-2xl bg-muted px-3.5 py-3">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-sm font-semibold text-foreground capitalize">{format(parseISO(c.date), "EEE, dd/MM/yyyy", { locale: ptBR })}</span>
                                                <span className={cn("text-xs font-semibold px-2 py-0.5 rounded-full shrink-0", STATUS_COR[c.status] || "bg-muted text-muted-foreground")}>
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

                    <section className="rounded-3xl bg-card p-5 flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                            <p className="text-sm font-semibold text-foreground">Excluir cadastro</p>
                            <p className="text-xs text-muted-foreground">Apaga também o registro de internação ligado.</p>
                        </div>
                        <BotaoOcupado variant="outline" ocupado={excluindo} textoOcupado="Excluindo..." onClick={() => excluir(paciente)} className="shrink-0 rounded-full border-destructive text-destructive hover:bg-destructive/10 hover:text-destructive">
                            <Trash2 aria-hidden className="h-4 w-4" /> Excluir
                        </BotaoOcupado>
                    </section>
                </Bloco>
            </Grade>
        </div>
    )
}
