"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { doModulo, slotDoModulo, type ModuloConsulta } from "@/lib/modulo-consulta"
import { useAuth } from "@/lib/auth-context"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { CalendarDays, Check, ChevronsUpDown, Pencil, Plus, Save, Trash2, Users, X } from "lucide-react"
import { addDays, format, parseISO, startOfToday, isToday, isTomorrow } from "date-fns"
import { ptBR } from "date-fns/locale"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { avisar, confirmar } from "@/lib/feedback"
import { cn } from "@/lib/utils"
import { Bloco, Grade, ICONES } from "@/components/pagina"
import { FaixaStatus } from "@/app/(authenticated)/triagem/faixa"
import { BotaoOcupado, Listagem, useDestaque } from "@/components/listagem"

// "2026-12-15" precisa ser lido como data local. new Date("2026-12-15") é meia-noite UTC,
// que no Brasil vira o dia anterior às 21h — e a vaga de hoje sumia da lista.
const dataLocal = (iso: string) => parseISO(iso.slice(0, 10))

function rotuloDia(d: Date) {
    if (isToday(d)) return "Hoje"
    if (isTomorrow(d)) return "Amanhã"
    return format(d, "EEEE", { locale: ptBR })
}

const iniciais = (n: string) => {
    const p = n.replace(/^(DR|DRA)\.?\s+/i, "").trim().split(/\s+/).filter(Boolean)
    return ((p[0]?.[0] || "?") + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase()
}

export function DoctorSlotsManager({ modulo = "Consulta" }: { modulo?: ModuloConsulta }) {
    const { doctors, doctorSlots: todasVagas, consultations, updateDoctorSlot, deleteDoctorSlot, isLoading } = useAuth()
    // Consulta e Retorno têm vagas separadas
    const doctorSlots = useMemo(() => todasVagas.filter(s => slotDoModulo(s, modulo)), [todasVagas, modulo])
    const rotulo = modulo === "Retorno" ? "retorno" : "consulta"

    // Registro coletivo: vários médicos × vários dias, com a mesma quantidade de vagas
    const [medicosSel, setMedicosSel] = useState<string[]>([])
    const [datas, setDatas] = useState<Date[]>([startOfToday()])
    const [maxSlots, setMaxSlots] = useState<string>("10")
    const [isSaving, setIsSaving] = useState(false)
    const [medicosAberto, setMedicosAberto] = useState(false)
    const [sucesso, setSucesso] = useState<{ qtd: number; medicos: string[]; dias: Date[]; total: number; editou: boolean } | null>(null)
    const [editando, setEditando] = useState<string | null>(null) // "medico|data" da vaga em edição
    const formRef = useRef<HTMLDivElement>(null)
    const [cancelando, setCancelando] = useState<string | null>(null)
    const [destacados, setDestacados] = useState<string[]>([])
    const [marca, marcar] = useDestaque()

    const nomeMedico = (id: string) => doctors.find(d => String(d.id) === String(id))?.name || "Médico excluído"
    const datasOrdenadas = useMemo(() => [...datas].sort((a, b) => a.getTime() - b.getTime()), [datas])
    const alternarMedico = (id: string) => { setEditando(null); setMedicosSel(l => l.includes(id) ? l.filter(x => x !== id) : [...l, id]) }
    const total = medicosSel.length * datas.length

    // Pacientes já agendados naquela vaga (encaixe não ocupa vaga)
    const ocupadas = (doctorId: string, dia: string) =>
        consultations.filter(c => String(c.doctor_id) === String(doctorId) && c.date === dia && !c.encaixe && doModulo(c, modulo)).length

    const qtdAtual = Number.parseInt(maxSlots)

    const sair = () => { setEditando(null) }

    const editar = (doctorId: string, dia: string, max: number) => {
        setMedicosSel([String(doctorId)])
        setDatas([dataLocal(dia)])
        setMaxSlots(String(max))
        setEditando(`${doctorId}|${dia}`)
        formRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })
    }

    const handleSave = async () => {
        if (isSaving || medicosSel.length === 0 || datas.length === 0) return
        const qtd = Number.parseInt(maxSlots)
        if (Number.isNaN(qtd) || qtd < 0) {
            avisar("Informe uma quantidade de vagas válida.", "aviso")
            return
        }
        const combos = medicosSel.flatMap(m => datasOrdenadas.map(d => ({ m, dia: format(d, "yyyy-MM-dd") })))
        const abaixo = combos.filter(c => qtd < ocupadas(c.m, c.dia)).length
        if (abaixo > 0) {
            const ok = await confirmar({
                titulo: "Menos vagas que agendamentos",
                mensagem: `Em ${abaixo} ${abaixo === 1 ? "dia" : "dias"} já há mais ${modulo === "Retorno" ? "retornos" : "consultas"} agendados do que ${qtd} vagas. Ninguém mais poderá agendar nesses dias, mas os já agendados continuam valendo.`,
                confirmarTexto: "Salvar mesmo assim",
            })
            if (!ok) return
        }

        setIsSaving(true)
        let falhas = 0
        const gravadas: string[] = []
        for (const c of combos) {
            try { await updateDoctorSlot({ doctor_id: c.m, date: c.dia, max_slots: qtd, tipo: modulo }); gravadas.push(`${c.m}|${c.dia}`) }
            catch { falhas++ }
        }
        setIsSaving(false)
        setDestacados(gravadas)
        marcar("vagas")
        const feitos = combos.length - falhas
        if (falhas === 0) {
            // Feedback em tela cheia e formulário limpo para o próximo lançamento
            setSucesso({ qtd, medicos: medicosSel.map(nomeMedico), dias: datasOrdenadas, total: combos.length, editou: editando !== null })
            setMedicosSel([]); setDatas([]); setMaxSlots(""); setEditando(null)
        } else {
            avisar(feitos > 0 ? `${feitos} salvos e ${falhas} falharam. Tente de novo para os que faltaram.` : "Não foi possível salvar as vagas. Verifique a conexão e tente de novo.", "erro")
        }
    }

    const cancelarVagas = async (doctorId: string, dia: string) => {
        const nome = nomeMedico(doctorId)
        const agendados = ocupadas(doctorId, dia)
        const ok = await confirmar({
            titulo: "Cancelar vagas",
            mensagem: agendados > 0
                ? `Cancelar as vagas de ${nome} em ${format(dataLocal(dia), "dd/MM")}? Já há ${agendados} ${modulo === "Retorno" ? "retornos" : "consultas"} agendados: eles continuam no quadro, mas ninguém mais poderá agendar nesse dia.`
                : `Cancelar as vagas de ${nome} em ${format(dataLocal(dia), "dd/MM")}? Nenhum paciente está agendado.`,
            confirmarTexto: "Cancelar vagas",
            perigo: true,
        })
        if (!ok) return
        setCancelando(`${doctorId}|${dia}`)
        try {
            await deleteDoctorSlot({ doctor_id: doctorId, date: dia, tipo: modulo })
            if (editando === `${doctorId}|${dia}`) { setEditando(null); setMedicosSel([]); setDatas([]); setMaxSlots("") }
            avisar(`Vagas de ${nome} em ${format(dataLocal(dia), "dd/MM")} canceladas.`, "sucesso")
        } catch {
            avisar("Não foi possível cancelar as vagas. Verifique a conexão e tente de novo.", "erro")
        } finally {
            setCancelando(null)
        }
    }

    // Vagas de hoje em diante, agrupadas por dia
    const dias = useMemo(() => {
        const hoje = startOfToday()
        const grupos = new Map<string, typeof doctorSlots>()
        doctorSlots
            .filter(s => s.date && dataLocal(s.date) >= hoje)
            .sort((a, b) => a.date.localeCompare(b.date))
            .forEach(s => {
                const k = s.date.slice(0, 10)
                grupos.set(k, [...(grupos.get(k) || []), s])
            })
        return [...grupos.entries()]
    }, [doctorSlots])

    const hojeIso = format(new Date(), "yyyy-MM-dd")
    const vagasHoje = (dias.find(([d]) => d === hojeIso)?.[1] || []).reduce((t, s) => t + s.max_slots, 0)
    const totalVagas = dias.reduce((t, [, l]) => t + l.reduce((a, s) => a + s.max_slots, 0), 0)

    const emEdicao = editando !== null
    const qtdInvalida = maxSlots !== "" && (Number.isNaN(qtdAtual) || qtdAtual < 0)
    const chaveVaga = (s: { doctor_id: string; date: string }) => `${s.doctor_id}|${s.date.slice(0, 10)}`
    const linhas = useMemo(() => dias.flatMap(([, l]) => l), [dias])
    const totalDoDia = (dia: string) => (dias.find(([d]) => d === dia.slice(0, 10))?.[1] || []).reduce((t, s) => t + s.max_slots, 0)

    return (
        <div className="space-y-4">
            <Grade>
                <Bloco largura={4} className="md:col-span-12">
                {/* Definir / editar */}
                <div ref={formRef} className={cn("rounded-3xl border transition-colors min-w-0", emEdicao ? "border-amber-300 bg-amber-50" : "border-border/60 bg-card")}>
                    <div className={cn("px-4 py-3 flex items-center justify-between gap-2 border-b rounded-t-3xl", emEdicao ? "bg-amber-100 border-amber-200" : "bg-card")}>
                        <h4 className={cn("text-sm font-semibold flex items-center gap-2", emEdicao ? "text-amber-800" : "text-foreground")}>
                            {emEdicao ? <><Pencil className="h-4 w-4" /> Editando vagas</> : <><Plus className="h-4 w-4 text-muted-foreground" /> Definir vagas</>}
                        </h4>
                        {emEdicao && (
                            <button onClick={sair} className="text-sm font-medium text-secondary-foreground hover:text-foreground inline-flex items-center gap-1 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
                                <X className="h-3.5 w-3.5" /> Cancelar edição
                            </button>
                        )}
                    </div>

                    <div className="p-4 space-y-5">
                        {/* 1. Médicos */}
                        <div className="space-y-3">
                            <Passo n={1} titulo="Médicos" detalhe={medicosSel.length > 0 ? `${medicosSel.length} selecionado${medicosSel.length === 1 ? "" : "s"}` : undefined} />
                            <Popover open={medicosAberto} onOpenChange={setMedicosAberto}>
                                <PopoverTrigger asChild>
                                    <Button variant="outline" role="combobox" aria-expanded={medicosAberto} className="w-full h-10 rounded-lg justify-between font-medium bg-card border-input">
                                        <span className="flex items-center gap-2 text-secondary-foreground truncate"><Users className="h-4 w-4" />{medicosSel.length === 0 ? "Selecionar médicos" : "Adicionar ou remover médicos"}</span>
                                        <ChevronsUpDown className="h-4 w-4 opacity-50" />
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent align="start" className="p-0 rounded-lg shadow-md z-[300] w-[var(--radix-popover-trigger-width)] min-w-[18rem]">
                                    <Command className="rounded-lg">
                                        <CommandInput placeholder="Buscar médico..." className="h-11" />
                                        <CommandList className="max-h-64">
                                            <CommandEmpty>Nenhum médico encontrado.</CommandEmpty>
                                            <CommandGroup>
                                                <CommandItem
                                                    value="__todos__ selecionar todos"
                                                    onSelect={() => { setEditando(null); setMedicosSel(medicosSel.length === doctors.length ? [] : doctors.map(d => String(d.id))) }}
                                                    className="font-semibold"
                                                >
                                                    <Caixa on={medicosSel.length === doctors.length && doctors.length > 0} />
                                                    {medicosSel.length === doctors.length ? "Desmarcar todos" : "Selecionar todos"}
                                                </CommandItem>
                                                {doctors.map(doc => {
                                                    const on = medicosSel.includes(String(doc.id))
                                                    return (
                                                        <CommandItem key={doc.id} value={doc.name} onSelect={() => alternarMedico(String(doc.id))} className="gap-2.5">
                                                            <Caixa on={on} />
                                                            <span className="text-sm font-medium truncate">{doc.name}</span>
                                                        </CommandItem>
                                                    )
                                                })}
                                            </CommandGroup>
                                        </CommandList>
                                    </Command>
                                </PopoverContent>
                            </Popover>

                            {medicosSel.length > 0 && (
                                <ul className="rounded-lg border divide-y overflow-hidden">
                                    {medicosSel.map(id => {
                                        const nome = nomeMedico(id)
                                        return (
                                            <li key={id} className="flex items-center gap-3 pl-3 pr-2 py-2 animate-in fade-in slide-in-from-top-1 duration-150">
                                                <span className="h-8 w-8 shrink-0 rounded-md bg-muted text-secondary-foreground grid place-items-center text-xs font-semibold">{iniciais(nome)}</span>
                                                <span className="flex-1 min-w-0 truncate text-sm font-semibold text-foreground">{nome}</span>
                                                <button onClick={() => alternarMedico(id)} aria-label={`Remover ${nome}`} className="h-8 w-8 shrink-0 rounded-md text-muted-foreground hover:text-destructive hover:bg-red-50 grid place-items-center transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
                                                    <X className="h-4 w-4" />
                                                </button>
                                            </li>
                                        )
                                    })}
                                    <li className="px-3 py-1.5 text-right bg-muted">
                                        <button onClick={() => setMedicosSel([])} className="text-xs font-medium text-secondary-foreground hover:text-destructive rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">Remover todos</button>
                                    </li>
                                </ul>
                            )}
                        </div>

                        {/* 2. Dias */}
                        <div className="space-y-3">
                            <Passo n={2} titulo="Dias" detalhe={datas.length > 0 ? `${datas.length} selecionado${datas.length === 1 ? "" : "s"}` : undefined} />
                            <div className="flex justify-center rounded-xl border bg-card">
                                <Calendar
                                    mode="multiple"
                                    locale={ptBR}
                                    selected={datas}
                                    onSelect={(ds) => { setEditando(null); setDatas(ds ?? []) }}
                                    disabled={(date) => date.getDay() === 0 || date < startOfToday()}
                                />
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                                {[
                                    { r: "Hoje", f: () => [startOfToday()] },
                                    { r: "Amanhã", f: () => [addDays(startOfToday(), 1)].filter(d => d.getDay() !== 0) },
                                    {
                                        r: "Resto da semana", f: () => {
                                            const hoje = startOfToday()
                                            const ate = hoje.getDay() === 0 ? 6 : 6 - hoje.getDay()
                                            return Array.from({ length: ate + 1 }, (_, i) => addDays(hoje, i)).filter(d => d.getDay() !== 0)
                                        },
                                    },
                                ].map(a => (
                                    <button key={a.r} onClick={() => { setEditando(null); setDatas(a.f()) }}
                                        className="h-8 px-3 rounded-md text-xs font-medium border border-input bg-card text-secondary-foreground hover:bg-muted transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
                                        {a.r}
                                    </button>
                                ))}
                            </div>
                            {datas.length > 0 && (
                                <div className="flex flex-wrap gap-1.5">
                                    {datasOrdenadas.map(d => (
                                        <span key={d.getTime()} className="h-8 pl-3 pr-1.5 rounded-md bg-muted border text-xs font-medium text-foreground inline-flex items-center gap-1 animate-in fade-in duration-150">
                                            <span className="capitalize">{format(d, "EEE dd/MM", { locale: ptBR })}</span>
                                            <button onClick={() => setDatas(l => l.filter(x => x.getTime() !== d.getTime()))} aria-label="Remover dia" className="h-6 w-6 rounded-md hover:bg-card grid place-items-center outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"><X className="h-3 w-3" /></button>
                                        </span>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* 3. Vagas */}
                        <div className="space-y-3">
                            <Passo n={3} titulo="Vagas por médico, em cada dia" />
                            <div className="relative">
                                <Input
                                    type="number"
                                    inputMode="numeric"
                                    value={maxSlots}
                                    onChange={(e) => setMaxSlots(e.target.value)}
                                    onKeyDown={(e) => { if (e.key === "Enter") handleSave() }}
                                    min="0"
                                    placeholder="0"
                                    aria-label="Vagas por médico, em cada dia"
                                    aria-invalid={qtdInvalida || (total > 0 && maxSlots === "")}
                                    className="h-11 rounded-lg !bg-card border-input text-xl font-semibold tabular-nums pl-4 pr-20 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                                />
                                <span className="absolute right-5 top-1/2 -translate-y-1/2 text-sm font-medium text-muted-foreground pointer-events-none">vagas</span>
                            </div>
                            {qtdInvalida && <p role="alert" className="text-xs font-medium text-destructive">Informe uma quantidade de vagas válida (zero ou mais).</p>}
                            {!qtdInvalida && total > 0 && maxSlots === "" && <p role="alert" className="text-xs font-medium text-destructive">Informe a quantidade de vagas.</p>}
                        </div>

                        {/* Resumo */}
                        <div className={cn("rounded-lg border p-3 transition-colors", total === 0 ? "border-dashed" : emEdicao ? "bg-card border-amber-300" : "bg-muted")}>
                            {total === 0 ? (
                                <p className="text-sm text-muted-foreground">Escolha ao menos um médico e um dia.</p>
                            ) : (
                                <div className="flex items-center justify-between gap-3">
                                    <div className="text-sm leading-snug text-foreground">
                                        <p className="font-semibold text-lg tabular-nums">
                                            {(Number.isNaN(qtdAtual) ? 0 : qtdAtual) * total} <span className="text-sm font-medium text-muted-foreground">vagas no total</span>
                                        </p>
                                        <p className="text-muted-foreground text-xs mt-0.5">
                                            {Number.isNaN(qtdAtual) ? 0 : qtdAtual} × {medicosSel.length} {medicosSel.length === 1 ? "médico" : "médicos"} × {datas.length} {datas.length === 1 ? "dia" : "dias"}
                                        </p>
                                    </div>
                                    <div className="text-right shrink-0">
                                        <p className="text-2xl font-semibold tabular-nums leading-none text-foreground">{total}</p>
                                        <p className="text-xs text-muted-foreground mt-1">{total === 1 ? "registro" : "registros"}</p>
                                    </div>
                                </div>
                            )}
                        </div>
                        {total > 1 && <p className="-mt-3 text-xs text-center text-muted-foreground">Vagas que já existem nesses dias serão atualizadas.</p>}

                        <BotaoOcupado
                            className="w-full h-10 rounded-lg font-semibold"
                            onClick={handleSave}
                            ocupado={isSaving}
                            textoOcupado="Salvando..."
                            disabled={total === 0 || qtdInvalida || maxSlots === ""}
                        >
                            {emEdicao ? <Check className="h-4 w-4 mr-2" /> : <Save className="h-4 w-4 mr-2" />}
                            {emEdicao ? "Salvar alteração" : "Definir vagas"}
                        </BotaoOcupado>
                    </div>
                </div>

                </Bloco>

                {/* Vagas definidas */}
                <Bloco largura={8}>
                    <section className="min-w-0 space-y-4 rounded-3xl border border-border/60 bg-card p-4 sm:p-5">
                        <div>
                            <h4 className="text-base font-semibold text-foreground">Vagas definidas a partir de hoje</h4>
                            <p className="text-sm text-muted-foreground">Quantidade por médico em cada dia (segunda a sábado)</p>
                        </div>
                        <FaixaStatus
                            rotulo="Resumo das vagas"
                            className="@lg:grid-cols-3"
                            itens={[
                                { titulo: `Vagas de ${rotulo} hoje`, valor: vagasHoje, icon: ICONES.vagas },
                                { titulo: "Vagas de hoje em diante", valor: totalVagas, icon: ICONES.agenda },
                                { titulo: "Dias com vagas", valor: dias.length, icon: ICONES.data },
                            ]}
                        />
                    </section>
                    <Listagem
                        rotulo="Vagas definidas"
                        tituloNome="Médico"
                        ordenarPorNome
                        itens={linhas}
                        chave={chaveVaga}
                        nome={s => nomeMedico(s.doctor_id)}
                        colunas={[
                            {
                                id: "dia", titulo: "Dia", valor: s => s.date,
                                celula: s => {
                                    const d = dataLocal(s.date)
                                    return (
                                        <>
                                            <span className="block font-semibold capitalize text-foreground">{rotuloDia(d)}</span>
                                            <span className="block text-xs text-muted-foreground">{format(d, "dd/MM/yyyy")} · {totalDoDia(s.date)} vagas no dia</span>
                                        </>
                                    )
                                },
                            },
                            {
                                id: "vagas", titulo: "Vagas", valor: s => s.max_slots,
                                celula: s => <span className="text-2xl font-semibold leading-none text-foreground">{s.max_slots}</span>,
                            },
                            {
                                id: "agendados", titulo: "Agendados", valor: s => ocupadas(s.doctor_id, s.date.slice(0, 10)),
                                celula: s => {
                                    const usadas = ocupadas(s.doctor_id, s.date.slice(0, 10))
                                    const pct = s.max_slots > 0 ? Math.min(100, (usadas / s.max_slots) * 100) : 0
                                    return (
                                        <div className="min-w-24">
                                            <span>{usadas} {usadas === 1 ? "agendado" : "agendados"}</span>
                                            <div aria-hidden className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                                                <div className={cn("h-full rounded-full", pct >= 100 ? "bg-destructive" : pct > 70 ? "bg-amber-500" : "bg-chart")} style={{ width: `${pct}%` }} />
                                            </div>
                                        </div>
                                    )
                                },
                            },
                        ]}
                        status={s => {
                            const usadas = ocupadas(s.doctor_id, s.date.slice(0, 10))
                            return s.max_slots > 0 && usadas >= s.max_slots
                                ? { rotulo: "Lotada", tom: "perigo" }
                                : { rotulo: `${Math.max(0, s.max_slots - usadas)} livres`, tom: "sucesso" }
                        }}
                        acoes={s => {
                            const dia = s.date.slice(0, 10)
                            return [
                                { rotulo: "Editar", icon: Pencil, onClick: () => editar(String(s.doctor_id), dia, s.max_slots) },
                                { rotulo: "Cancelar vagas", icon: Trash2, perigo: true, ocupado: cancelando === chaveVaga(s), desabilitado: !!cancelando || isSaving, onClick: () => cancelarVagas(String(s.doctor_id), dia) },
                            ]
                        }}
                        selecionado={editando}
                        destaque={marca ? destacados : null}
                        porPagina={15}
                        carregando={isLoading}
                        vazio={{ titulo: "Nenhuma vaga configurada", dica: "Escolha médico, data e quantidade para definir.", icon: ICONES.vagas }}
                    />
                </Bloco>
            </Grade>
            {sucesso && <VagasDefinidas dados={sucesso} modulo={modulo} fechar={() => setSucesso(null)} />}
        </div>
    )
}

function Passo({ n, titulo, detalhe }: { n: number; titulo: string; detalhe?: string }) {
    return (
        <div className="flex items-center gap-2.5">
            <span className="h-6 w-6 rounded-full bg-muted text-foreground grid place-items-center text-xs font-semibold shrink-0">{n}</span>
            <span className="text-sm font-semibold text-foreground">{titulo}</span>
            {detalhe && <span className="ml-auto text-xs font-medium text-secondary-foreground bg-muted border rounded-md px-2 py-0.5">{detalhe}</span>}
        </div>
    )
}

function Caixa({ on }: { on: boolean }) {
    return (
        <span className={cn("h-4 w-4 shrink-0 rounded border grid place-items-center transition-colors", on ? "bg-primary border-primary text-primary-foreground" : "border-input bg-card")}>
            {on && <Check className="h-3 w-3" />}
        </span>
    )
}

function VagasDefinidas({ dados, modulo, fechar }: { dados: { qtd: number; medicos: string[]; dias: Date[]; total: number; editou: boolean }; modulo: ModuloConsulta; fechar: () => void }) {
    useEffect(() => {
        const t = (e: KeyboardEvent) => { if (e.key === "Escape" || e.key === "Enter") fechar() }
        window.addEventListener("keydown", t)
        return () => window.removeEventListener("keydown", t)
    }, [fechar])

    return createPortal(
        <div role="alertdialog" aria-modal="true" aria-label="Vagas definidas" className="fixed inset-0 z-[400] overflow-y-auto bg-black/50 animate-in fade-in duration-200">
            <div className="min-h-full grid place-items-center p-4">
                <div className="w-full max-w-lg rounded-xl border bg-card p-5 space-y-4 text-center shadow-lg animate-in zoom-in-95 duration-200">
                    <span className="mx-auto grid place-items-center h-12 w-12 rounded-full bg-emerald-50 text-emerald-700">
                        <Check aria-hidden className="h-6 w-6" />
                    </span>

                    <div>
                        <h2 className="text-base font-semibold text-foreground">{dados.editou ? "Vagas atualizadas!" : "Vagas definidas!"}</h2>
                        <p className="text-sm text-muted-foreground mt-1">
                            Vagas de {modulo === "Retorno" ? "retorno" : "consulta"} registradas com sucesso.
                        </p>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                        {[
                            { v: dados.qtd, r: dados.qtd === 1 ? "vaga por médico" : "vagas por médico" },
                            { v: dados.medicos.length, r: dados.medicos.length === 1 ? "médico" : "médicos" },
                            { v: dados.dias.length, r: dados.dias.length === 1 ? "dia" : "dias" },
                        ].map(x => (
                            <div key={x.r} className="rounded-lg border p-3">
                                <p className="text-2xl font-semibold tabular-nums text-foreground">{x.v}</p>
                                <p className="text-xs text-muted-foreground mt-0.5">{x.r}</p>
                            </div>
                        ))}
                    </div>

                    <div className="rounded-lg border p-3 text-left space-y-3 max-h-[35vh] overflow-y-auto">
                        <div>
                            <p className="text-xs font-medium text-muted-foreground mb-1.5">Médicos</p>
                            <div className="flex flex-wrap gap-1.5">
                                {dados.medicos.map(m => <span key={m} className="px-2 py-0.5 rounded-md bg-muted text-xs font-medium text-foreground">{m}</span>)}
                            </div>
                        </div>
                        <div>
                            <p className="text-xs font-medium text-muted-foreground mb-1.5">Dias</p>
                            <div className="flex flex-wrap gap-1.5">
                                {dados.dias.map(d => <span key={d.getTime()} className="px-2 py-0.5 rounded-md bg-muted text-xs font-medium text-foreground capitalize">{format(d, "EEE dd/MM", { locale: ptBR })}</span>)}
                            </div>
                        </div>
                    </div>

                    <div>
                        <button autoFocus onClick={fechar} className="w-full h-10 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:bg-brand-strong transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
                            Concluir
                        </button>
                        <p className="mt-2 text-xs text-muted-foreground">Enter ou Esc para fechar</p>
                    </div>
                </div>
            </div>
        </div>,
        document.body,
    )
}
