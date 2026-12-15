"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { doModulo, slotDoModulo, type ModuloConsulta } from "@/lib/modulo-consulta"
import { useAuth } from "@/lib/auth-context"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { CalendarDays, CalendarIcon, Check, ChevronsUpDown, Loader2, Pencil, Plus, Save, Trash2, Users, X } from "lucide-react"
import { addDays, format, parseISO, startOfToday, isToday, isTomorrow } from "date-fns"
import { ptBR } from "date-fns/locale"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { avisar, confirmar } from "@/lib/feedback"
import { cn } from "@/lib/utils"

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
    const { doctors, doctorSlots: todasVagas, consultations, updateDoctorSlot, deleteDoctorSlot } = useAuth()
    // Consulta e Retorno têm vagas separadas
    const doctorSlots = useMemo(() => todasVagas.filter(s => slotDoModulo(s, modulo)), [todasVagas, modulo])
    const rotulo = modulo === "Retorno" ? "retorno" : "consulta"

    // Registro coletivo: vários médicos × vários dias, com a mesma quantidade de vagas
    const [medicosSel, setMedicosSel] = useState<string[]>([])
    const [datas, setDatas] = useState<Date[]>([startOfToday()])
    const [maxSlots, setMaxSlots] = useState<string>("10")
    const [isSaving, setIsSaving] = useState(false)
    const [calendarioAberto, setCalendarioAberto] = useState(false)
    const [medicosAberto, setMedicosAberto] = useState(false)
    const [sucesso, setSucesso] = useState<{ qtd: number; medicos: string[]; dias: Date[]; total: number; editou: boolean } | null>(null)
    const [editando, setEditando] = useState<string | null>(null) // "medico|data" da vaga em edição
    const formRef = useRef<HTMLDivElement>(null)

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
        if (medicosSel.length === 0 || datas.length === 0) return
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
        for (const c of combos) {
            try { await updateDoctorSlot({ doctor_id: c.m, date: c.dia, max_slots: qtd, tipo: modulo }) }
            catch { falhas++ }
        }
        setIsSaving(false)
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
        try {
            await deleteDoctorSlot({ doctor_id: doctorId, date: dia, tipo: modulo })
            if (editando === `${doctorId}|${dia}`) { setEditando(null); setMedicosSel([]); setDatas([]); setMaxSlots("") }
            avisar(`Vagas de ${nome} em ${format(dataLocal(dia), "dd/MM")} canceladas.`, "sucesso")
        } catch {
            avisar("Não foi possível cancelar as vagas. Verifique a conexão e tente de novo.", "erro")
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

    return (
        <section className="rounded-3xl bg-card border border-border/60 shadow-card overflow-hidden">
            <header className="flex flex-col md:flex-row md:items-center gap-4 px-6 py-5 border-b border-border/50 bg-gradient-to-r from-teal-600 to-emerald-500 text-white">
                <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className="h-11 w-11 rounded-2xl bg-white/20 ring-1 ring-white/30 grid place-items-center shrink-0">
                        <CalendarDays className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                        <h3 className="text-lg font-bold leading-tight">Vagas de {rotulo}</h3>
                        <p className="text-sm text-teal-50">Quantidade de vagas por médico em cada dia (segunda a sábado)</p>
                    </div>
                </div>
                <div className="flex gap-3">
                    {[{ r: "Vagas hoje", v: vagasHoje }, { r: "Próximos dias", v: totalVagas }].map(x => (
                        <div key={x.r} className="px-4 py-2 rounded-2xl bg-white/15 ring-1 ring-white/25">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-white/70">{x.r}</p>
                            <p className="text-xl font-bold tabular-nums leading-tight">{x.v}</p>
                        </div>
                    ))}
                </div>
            </header>

            <div className="p-5 md:p-6 grid grid-cols-1 xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] gap-6 items-start">
                {/* Definir / editar */}
                <div ref={formRef} className={cn("rounded-3xl border overflow-hidden transition-colors xl:sticky xl:top-24 shadow-sm", emEdicao ? "border-amber-300 bg-amber-50/40" : "border-border/60 bg-card")}>
                    <div className={cn("px-5 py-3.5 flex items-center justify-between gap-2 border-b", emEdicao ? "bg-amber-100/70 border-amber-200" : "bg-accent/30 border-border/50")}>
                        <h4 className={cn("text-sm font-bold flex items-center gap-2", emEdicao ? "text-amber-800" : "text-foreground")}>
                            {emEdicao ? <><Pencil className="h-4 w-4" /> Editando vagas</> : <><Plus className="h-4 w-4 text-teal-600" /> Definir vagas</>}
                        </h4>
                        {emEdicao && (
                            <button onClick={sair} className="text-xs font-semibold text-slate-600 hover:text-slate-900 inline-flex items-center gap-1">
                                <X className="h-3.5 w-3.5" /> Cancelar edição
                            </button>
                        )}
                    </div>

                    <div className="p-5 space-y-6">
                        {/* 1. Médicos */}
                        <div className="space-y-3">
                            <Passo n={1} titulo="Médicos" detalhe={medicosSel.length > 0 ? `${medicosSel.length} selecionado${medicosSel.length === 1 ? "" : "s"}` : undefined} />
                            <Popover open={medicosAberto} onOpenChange={setMedicosAberto}>
                                <PopoverTrigger asChild>
                                    <Button variant="outline" role="combobox" aria-expanded={medicosAberto} className="w-full h-12 rounded-xl justify-between font-medium !bg-white border-slate-300 shadow-sm hover:border-slate-400">
                                        <span className="flex items-center gap-2 text-slate-600"><Users className="h-4 w-4" />{medicosSel.length === 0 ? "Selecionar médicos" : "Adicionar ou remover médicos"}</span>
                                        <ChevronsUpDown className="h-4 w-4 opacity-50" />
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent align="start" className="p-0 rounded-2xl shadow-premium z-[300] w-[var(--radix-popover-trigger-width)] min-w-[18rem]">
                                    <Command className="rounded-2xl">
                                        <CommandInput placeholder="Buscar médico..." className="h-11" />
                                        <CommandList className="max-h-64">
                                            <CommandEmpty>Nenhum médico encontrado.</CommandEmpty>
                                            <CommandGroup>
                                                <CommandItem
                                                    value="__todos__ selecionar todos"
                                                    onSelect={() => { setEditando(null); setMedicosSel(medicosSel.length === doctors.length ? [] : doctors.map(d => String(d.id))) }}
                                                    className="font-semibold text-teal-700"
                                                >
                                                    <Caixa on={medicosSel.length === doctors.length && doctors.length > 0} />
                                                    {medicosSel.length === doctors.length ? "Desmarcar todos" : "Selecionar todos"}
                                                </CommandItem>
                                                {doctors.map(doc => {
                                                    const on = medicosSel.includes(String(doc.id))
                                                    return (
                                                        <CommandItem key={doc.id} value={doc.name} onSelect={() => alternarMedico(String(doc.id))} className="gap-2.5">
                                                            <Caixa on={on} />
                                                            <span className="uppercase text-[13px] font-medium truncate">{doc.name}</span>
                                                        </CommandItem>
                                                    )
                                                })}
                                            </CommandGroup>
                                        </CommandList>
                                    </Command>
                                </PopoverContent>
                            </Popover>

                            {medicosSel.length > 0 && (
                                <ul className="rounded-2xl border border-border/60 bg-accent/20 divide-y divide-border/40 overflow-hidden">
                                    {medicosSel.map(id => {
                                        const nome = nomeMedico(id)
                                        return (
                                            <li key={id} className="flex items-center gap-3 pl-3 pr-2 py-2 animate-in fade-in slide-in-from-top-1 duration-150">
                                                <span className="h-8 w-8 shrink-0 rounded-lg bg-teal-100 text-teal-700 grid place-items-center text-[11px] font-bold">{iniciais(nome)}</span>
                                                <span className="flex-1 min-w-0 truncate text-[13px] font-semibold uppercase text-foreground">{nome}</span>
                                                <button onClick={() => alternarMedico(id)} aria-label={`Remover ${nome}`} className="h-7 w-7 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 grid place-items-center transition-colors">
                                                    <X className="h-4 w-4" />
                                                </button>
                                            </li>
                                        )
                                    })}
                                    <li className="px-3 py-1.5 text-right bg-card/60">
                                        <button onClick={() => setMedicosSel([])} className="text-xs font-semibold text-slate-500 hover:text-red-600">Remover todos</button>
                                    </li>
                                </ul>
                            )}
                        </div>

                        {/* 2. Dias */}
                        <div className="space-y-3">
                            <Passo n={2} titulo="Dias" detalhe={datas.length > 0 ? `${datas.length} selecionado${datas.length === 1 ? "" : "s"}` : undefined} />
                            <div className="flex gap-2">
                                <Popover open={calendarioAberto} onOpenChange={setCalendarioAberto}>
                                    <PopoverTrigger asChild>
                                        <Button variant="outline" className="flex-1 h-12 rounded-xl justify-start font-medium !bg-white border-slate-300 shadow-sm hover:border-slate-400 text-slate-600">
                                            <CalendarIcon className="mr-2 h-4 w-4" />
                                            {datas.length === 0 ? "Escolher dias" : "Adicionar ou remover dias"}
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-auto p-0 z-[300]">
                                        <Calendar
                                            mode="multiple"
                                            selected={datas}
                                            onSelect={(ds) => { setEditando(null); setDatas(ds ?? []) }}
                                            initialFocus
                                            disabled={(date) => date.getDay() === 0 || date < startOfToday()}
                                        />
                                    </PopoverContent>
                                </Popover>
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
                                        className="h-8 px-3 rounded-full text-xs font-semibold border border-slate-300 bg-white text-slate-700 hover:border-teal-500 hover:text-teal-700 transition-colors">
                                        {a.r}
                                    </button>
                                ))}
                            </div>
                            {datas.length > 0 && (
                                <div className="flex flex-wrap gap-1.5">
                                    {datasOrdenadas.map(d => (
                                        <span key={d.getTime()} className="h-8 pl-3 pr-1.5 rounded-full bg-teal-50 border border-teal-200 text-xs font-semibold text-teal-800 inline-flex items-center gap-1 animate-in fade-in zoom-in-95 duration-150">
                                            <span className="capitalize">{format(d, "EEE dd/MM", { locale: ptBR })}</span>
                                            <button onClick={() => setDatas(l => l.filter(x => x.getTime() !== d.getTime()))} aria-label="Remover dia" className="h-5 w-5 rounded-full hover:bg-teal-100 grid place-items-center"><X className="h-3 w-3" /></button>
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
                                    className="h-14 rounded-xl !bg-white border-slate-300 shadow-sm text-2xl font-bold tabular-nums pl-5 pr-20 focus-visible:border-teal-500 focus-visible:ring-4 focus-visible:ring-teal-500/15 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                                />
                                <span className="absolute right-5 top-1/2 -translate-y-1/2 text-sm font-medium text-muted-foreground pointer-events-none">vagas</span>
                            </div>
                        </div>

                        {/* Resumo */}
                        <div className={cn("rounded-2xl p-4 text-white transition-colors", total === 0 ? "bg-slate-300" : emEdicao ? "bg-gradient-to-br from-amber-600 to-orange-500" : "bg-gradient-to-br from-teal-700 to-emerald-500")}>
                            {total === 0 ? (
                                <p className="text-sm font-semibold text-slate-600">Escolha ao menos um médico e um dia.</p>
                            ) : (
                                <div className="flex items-center justify-between gap-3">
                                    <div className="text-sm leading-snug">
                                        <p className="font-bold text-lg tabular-nums">
                                            {(Number.isNaN(qtdAtual) ? 0 : qtdAtual) * total} <span className="text-sm font-medium text-white/80">vagas no total</span>
                                        </p>
                                        <p className="text-white/85 text-xs mt-0.5">
                                            {Number.isNaN(qtdAtual) ? 0 : qtdAtual} × {medicosSel.length} {medicosSel.length === 1 ? "médico" : "médicos"} × {datas.length} {datas.length === 1 ? "dia" : "dias"}
                                        </p>
                                    </div>
                                    <div className="text-right shrink-0">
                                        <p className="text-2xl font-bold tabular-nums leading-none">{total}</p>
                                        <p className="text-[11px] text-white/80 mt-1">{total === 1 ? "registro" : "registros"}</p>
                                    </div>
                                </div>
                            )}
                        </div>
                        {total > 1 && <p className="-mt-3 text-[11px] text-center text-muted-foreground">Vagas que já existem nesses dias serão atualizadas.</p>}

                        <Button
                            className={cn("w-full h-12 rounded-xl font-semibold text-base", emEdicao && "bg-amber-600 hover:bg-amber-700")}
                            onClick={handleSave}
                            disabled={isSaving || total === 0}
                        >
                            {isSaving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : emEdicao ? <Check className="h-4 w-4 mr-2" /> : <Save className="h-4 w-4 mr-2" />}
                            {isSaving ? "Salvando" : emEdicao ? "Salvar alteração" : "Definir vagas"}
                        </Button>
                    </div>
                </div>

                {/* Vagas definidas */}
                <div className="space-y-3 min-w-0">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-teal-700">Vagas definidas a partir de hoje</h4>
                    {dias.length === 0 ? (
                        <div className="py-14 text-center rounded-2xl border border-dashed border-border/60">
                            <div className="mx-auto h-12 w-12 rounded-2xl bg-accent/60 grid place-items-center mb-3"><CalendarDays className="h-5 w-5 text-muted-foreground" /></div>
                            <p className="text-sm font-semibold text-foreground">Nenhuma vaga configurada</p>
                            <p className="text-xs text-muted-foreground mt-1">Escolha médico, data e quantidade ao lado.</p>
                        </div>
                    ) : (
                        <div className="space-y-5 max-h-[640px] overflow-y-auto custom-scrollbar pr-1">
                            {dias.map(([dia, slots]) => {
                                const d = dataLocal(dia)
                                return (
                                    <div key={dia}>
                                        <p className="text-sm font-bold text-foreground mb-2 flex items-baseline gap-2">
                                            <span className="capitalize">{rotuloDia(d)}</span>
                                            <span className="text-xs font-medium text-muted-foreground">{format(d, "dd/MM/yyyy")}</span>
                                            <span className="ml-auto text-xs font-semibold text-muted-foreground tabular-nums">{slots.reduce((t, s) => t + s.max_slots, 0)} vagas no dia</span>
                                        </p>
                                        <div className="grid grid-cols-1 2xl:grid-cols-2 gap-2.5">
                                            {slots.map(slot => {
                                                const usadas = ocupadas(slot.doctor_id, dia)
                                                const pct = slot.max_slots > 0 ? Math.min(100, (usadas / slot.max_slots) * 100) : 0
                                                const lotada = slot.max_slots > 0 && usadas >= slot.max_slots
                                                const emEdicaoEste = editando === `${slot.doctor_id}|${dia}`
                                                const nome = nomeMedico(slot.doctor_id)
                                                return (
                                                    <div
                                                        key={slot.id ?? `${slot.doctor_id}-${dia}`}
                                                        className={cn("rounded-2xl border p-3.5 flex items-center gap-3 transition-all",
                                                            emEdicaoEste ? "border-amber-300 bg-amber-50/70 shadow-sm" : "border-border/60 bg-card hover:border-primary/30 hover:shadow-sm")}
                                                    >
                                                        <span className="h-11 w-11 shrink-0 rounded-xl bg-teal-50 text-teal-700 grid place-items-center text-sm font-bold">
                                                            {iniciais(nome)}
                                                        </span>
                                                        <div className="flex-1 min-w-0">
                                                            <div className="flex items-baseline justify-between gap-2">
                                                                <span className="truncate text-sm font-bold text-foreground uppercase">{nome}</span>
                                                                <span className="shrink-0 tabular-nums">
                                                                    <span className={cn("text-lg font-bold", lotada ? "text-red-600" : "text-primary")}>{slot.max_slots}</span>
                                                                    <span className="text-[11px] text-muted-foreground ml-1">vagas</span>
                                                                </span>
                                                            </div>
                                                            <div className="mt-1.5 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                                                                <div className={cn("h-full rounded-full transition-all", lotada ? "bg-red-500" : pct > 70 ? "bg-amber-500" : "bg-emerald-500")} style={{ width: `${pct}%` }} />
                                                            </div>
                                                            <p className="mt-1 text-[11px] text-muted-foreground">
                                                                {lotada ? "Lotada" : `${Math.max(0, slot.max_slots - usadas)} livres`} · {usadas} {usadas === 1 ? "agendado" : "agendados"}
                                                            </p>
                                                        </div>
                                                        <button
                                                            onClick={() => editar(String(slot.doctor_id), dia, slot.max_slots)}
                                                            className="h-10 px-3 rounded-xl text-xs font-semibold border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-400 inline-flex items-center gap-1.5 shrink-0"
                                                        >
                                                            <Pencil className="h-3.5 w-3.5" /> Editar
                                                        </button>
                                                        <button
                                                            onClick={() => cancelarVagas(String(slot.doctor_id), dia)}
                                                            aria-label={`Cancelar vagas de ${nome}`}
                                                            title="Cancelar vagas"
                                                            className="h-10 w-10 rounded-xl border border-red-200 bg-white text-red-500 hover:bg-red-50 hover:border-red-300 grid place-items-center shrink-0 transition-colors"
                                                        >
                                                            <Trash2 className="h-4 w-4" />
                                                        </button>
                                                    </div>
                                                )
                                            })}
                                        </div>
                                    </div>
                                )
                            })}
                        </div>
                    )}
                </div>
            </div>
        {sucesso && <VagasDefinidas dados={sucesso} modulo={modulo} fechar={() => setSucesso(null)} />}
        </section>
    )
}

function Passo({ n, titulo, detalhe }: { n: number; titulo: string; detalhe?: string }) {
    return (
        <div className="flex items-center gap-2.5">
            <span className="h-6 w-6 rounded-full bg-teal-600 text-white grid place-items-center text-xs font-bold shrink-0">{n}</span>
            <span className="text-sm font-bold text-foreground">{titulo}</span>
            {detalhe && <span className="ml-auto text-xs font-semibold text-teal-700 bg-teal-50 border border-teal-200 rounded-full px-2.5 py-0.5">{detalhe}</span>}
        </div>
    )
}

function Caixa({ on }: { on: boolean }) {
    return (
        <span className={cn("h-4 w-4 shrink-0 rounded border grid place-items-center transition-colors", on ? "bg-teal-600 border-teal-600 text-white" : "border-slate-300 bg-white")}>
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
        <div role="alertdialog" aria-modal="true" aria-label="Vagas definidas" className="fixed inset-0 z-[400] overflow-y-auto bg-gradient-to-br from-teal-800 via-teal-700 to-emerald-600 text-white animate-in fade-in duration-300">
            <div className="absolute inset-0 pointer-events-none opacity-30" style={{ background: "radial-gradient(60rem 30rem at 50% -10%, rgba(255,255,255,.35), transparent)" }} />
            <div className="relative min-h-full grid place-items-center p-6">
                <div className="w-full max-w-2xl text-center space-y-7 animate-in zoom-in-95 slide-in-from-bottom-4 duration-500">
                    <div className="relative mx-auto h-28 w-28">
                        <span className="absolute inset-0 rounded-full bg-white/25 animate-ping" />
                        <span className="absolute -inset-3 rounded-full bg-white/10" />
                        <span className="relative h-28 w-28 rounded-full bg-white text-teal-600 grid place-items-center shadow-2xl">
                            <Check className="h-14 w-14 animate-in zoom-in-50 duration-500 delay-150" strokeWidth={3} />
                        </span>
                    </div>

                    <div className="space-y-2">
                        <h2 className="text-4xl md:text-5xl font-black tracking-tight">{dados.editou ? "Vagas atualizadas!" : "Vagas definidas!"}</h2>
                        <p className="text-lg text-teal-50">
                            Vagas de {modulo === "Retorno" ? "retorno" : "consulta"} registradas com sucesso.
                        </p>
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                        {[
                            { v: dados.qtd, r: dados.qtd === 1 ? "vaga por médico" : "vagas por médico" },
                            { v: dados.medicos.length, r: dados.medicos.length === 1 ? "médico" : "médicos" },
                            { v: dados.dias.length, r: dados.dias.length === 1 ? "dia" : "dias" },
                        ].map(x => (
                            <div key={x.r} className="rounded-2xl bg-white/15 ring-1 ring-white/25 backdrop-blur px-4 py-4">
                                <p className="text-4xl font-black tabular-nums">{x.v}</p>
                                <p className="text-xs font-semibold uppercase tracking-wider text-white/75 mt-1">{x.r}</p>
                            </div>
                        ))}
                    </div>

                    <div className="rounded-2xl bg-white/10 ring-1 ring-white/20 p-4 text-left space-y-3">
                        <div>
                            <p className="text-[11px] font-bold uppercase tracking-wider text-white/70 mb-1.5">Médicos</p>
                            <div className="flex flex-wrap gap-1.5">
                                {dados.medicos.map(m => <span key={m} className="px-3 py-1 rounded-full bg-white/20 text-xs font-semibold uppercase">{m}</span>)}
                            </div>
                        </div>
                        <div>
                            <p className="text-[11px] font-bold uppercase tracking-wider text-white/70 mb-1.5">Dias</p>
                            <div className="flex flex-wrap gap-1.5">
                                {dados.dias.map(d => <span key={d.getTime()} className="px-3 py-1 rounded-full bg-white/20 text-xs font-semibold capitalize">{format(d, "EEE dd/MM", { locale: ptBR })}</span>)}
                            </div>
                        </div>
                    </div>

                    <button autoFocus onClick={fechar} className="h-14 px-10 rounded-2xl bg-white text-teal-800 text-base font-bold shadow-xl hover:bg-teal-50 active:scale-[0.98] transition-all">
                        Concluir
                    </button>
                    <p className="text-xs text-white/60">Enter ou Esc para fechar</p>
                </div>
            </div>
        </div>,
        document.body,
    )
}
