"use client"

import { useState, useMemo, useEffect } from "react"
import { maskCPF, maskCNS, maskTel, soDigitos } from "@/lib/mascaras"
import { createPortal } from "react-dom"
import { acharVaga, doModulo, type ModuloConsulta } from "@/lib/modulo-consulta"
import { useAuth } from "@/lib/auth-context"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { CalendarIcon, Save, UserCheck, Phone, FileText, Stethoscope, Search, User, X, Check, Loader2, CalendarDays, Plus } from "lucide-react"
import { format, startOfToday } from "date-fns"
import { ptBR } from "date-fns/locale"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { searchMasterPatients, upsertMasterPatient } from "@/lib/patient-search"
import type { MasterPatient } from "@/lib/patient-search"

import { avisar } from "@/lib/feedback"
export function ConsultationForm({ modulo = "Consulta" }: { modulo?: ModuloConsulta }) {
    const retorno = modulo === "Retorno"
    const { user, doctors, receptionists, addConsultation, doctorSlots, consultations, patients } = useAuth()

    // Recepcionista da conta logada (pelo usuário; se não achar, pelo nome).
    // Só o administrador pode lançar em nome de outra recepcionista.
    const daConta = receptionists.find(r => r.username === user?.username)
        || receptionists.find(r => r.name.trim().toUpperCase() === (user?.name || "").trim().toUpperCase())
    const podeTrocar = user?.role === "admin"

    const [formData, setFormData] = useState({
        patient_id: undefined as number | undefined,
        patient_name: "",
        cpf: "",
        sus_card: "",
        phone: "",
        doctor_id: "",
        receptionist_name: "",
        date: startOfToday(),
    })

    const [isSaving, setIsSaving] = useState(false)

    // Preenche (e mantém) a recepcionista da conta; o admin pode trocar depois
    useEffect(() => {
        if (daConta && (!podeTrocar || !formData.receptionist_name)) {
            setFormData(f => f.receptionist_name === daConta.name ? f : { ...f, receptionist_name: daConta.name })
        }
    }, [daConta?.name, podeTrocar]) // eslint-disable-line react-hooks/exhaustive-deps
    // Resumo mostrado no cartão de sucesso depois de confirmar
    const [confirmado, setConfirmado] = useState<{ paciente: string; medico: string; data: Date; recepcionista: string; restantes: number | null } | null>(null)
    const [nameSearch, setNameSearch] = useState("")
    const [searchResults, setSearchResults] = useState<MasterPatient[]>([])
    const [showPatientResults, setShowPatientResults] = useState(false)

    useEffect(() => {
        const fetchResults = async () => {
            if (nameSearch.length < 3) {
                setSearchResults([])
                return
            }
            try {
                const results = await searchMasterPatients(nameSearch)
                setSearchResults(results)
            } catch (e) {}
        }
        
        const timeoutId = setTimeout(fetchResults, 300)
        return () => clearTimeout(timeoutId)
    }, [nameSearch])

    const handleSelectPatient = (p: any) => {
        setFormData({
            ...formData,
            patient_id: p.id,
            patient_name: p.full_name,
            cpf: p.cpf || "",
            sus_card: p.sus || "",
            phone: p.telefone || "",
        })
        setNameSearch(p.full_name)
        setShowPatientResults(false)
    }

    const clearSelectedPatient = () => {
        setFormData({
            ...formData,
            patient_id: undefined,
            patient_name: "",
            cpf: "",
            sus_card: "",
            phone: "",
        })
        setNameSearch("")
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!formData.patient_name || !formData.doctor_id || !formData.receptionist_name) {
            avisar("Preencha os campos obrigatórios!")
            return
        }

        setIsSaving(true)
        try {
            const formattedDate = format(formData.date, "yyyy-MM-dd")
            const result = await addConsultation({
                // patient_id da consulta aponta para a tabela "patients" (inteiro); o id da busca é do cadastro
                // mestre (uuid). Não enviamos: o addConsultation vincula pelo CPF ou cria o paciente.
                patient_name: formData.patient_name,
                cpf: formData.cpf,
                sus_card: formData.sus_card,
                phone: formData.phone,
                doctor_id: formData.doctor_id,
                receptionist_name: formData.receptionist_name,
                date: formattedDate,
                ...(retorno ? { tipo_consulta: "Retorno" } : {}),
            })

            if (result.success) {
                // Upsert to master registry
                await upsertMasterPatient({
                    full_name: formData.patient_name.toUpperCase(),
                    cpf: formData.cpf || undefined,
                    sus: formData.sus_card || undefined,
                    telefone: formData.phone || undefined,
                    origem_cadastro: 'consulta'
                })

                const medico = doctors.find(d => String(d.id) === String(formData.doctor_id))?.name || ""
                setConfirmado({
                    paciente: formData.patient_name.toUpperCase(),
                    medico,
                    data: formData.date,
                    recepcionista: formData.receptionist_name,
                    restantes: availability ? Math.max(0, availability.available - 1) : null,
                })
                setFormData({
                    patient_id: undefined,
                    patient_name: "",
                    cpf: "",
                    sus_card: "",
                    phone: "",
                    doctor_id: "",
                    receptionist_name: daConta?.name || "",
                    date: startOfToday(),
                })
                setNameSearch("")
            } else {
                avisar(result.message, "erro")
            }
        } catch (error) {
            avisar("Erro ao realizar agendamento.")
        } finally {
            setIsSaving(false)
        }
    }

    // Calculate available slots for selected doctor and date
    const getAvailability = () => {
        if (!formData.doctor_id || !formData.date) return null
        const dateStr = format(formData.date, "yyyy-MM-dd")
        const slot = acharVaga(doctorSlots, formData.doctor_id, dateStr, modulo)
        if (!slot) return { max: 0, scheduled: 0, available: 0 }

        // Encaixes de emergência não ocupam vaga
        const scheduled = consultations.filter(c => String(c.doctor_id) === String(formData.doctor_id) && c.date === dateStr && !c.encaixe && doModulo(c, modulo)).length
        return {
            max: slot.max_slots,
            scheduled,
            available: Math.max(0, slot.max_slots - scheduled)
        }
    }

    const availability = getAvailability()

    return (
        <Card className="shadow-premium border-border/50 bg-card/80 backdrop-blur-sm rounded-[2rem] overflow-hidden">
            <CardHeader className="pb-4">
                <CardTitle className="text-2xl font-black gradient-text uppercase tracking-tight">{retorno ? "Agendar Retorno" : "Agendar 1ª Consulta"}</CardTitle>
                <CardDescription className="text-muted-foreground font-bold">Cadastre novos pacientes ou selecione um existente do sistema</CardDescription>
            </CardHeader>
            <CardContent>
                <form onSubmit={handleSubmit} className="space-y-6">
                    {/* Paciente */}
                        <div className="space-y-2 relative">
                            <Label className="text-sm font-bold ml-1">Nome Completo do Paciente *</Label>
                            <div className="relative group">
                                <Input
                                    placeholder="Comece a digitar para buscar ou cadastrar novo..."
                                    className="rounded-2xl h-12 bg-accent/20 border-border/40 focus:ring-primary/20 pr-10"
                                    value={nameSearch || formData.patient_name}
                                    onChange={(e) => {
                                        const val = e.target.value.toUpperCase()
                                        setNameSearch(val)
                                        setFormData({ ...formData, patient_name: val, patient_id: undefined })
                                        setShowPatientResults(true)
                                    }}
                                    onFocus={() => setShowPatientResults(true)}
                                    required
                                />
                                {nameSearch && (
                                    <button
                                        type="button"
                                        onClick={clearSelectedPatient}
                                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full hover:bg-accent/40 text-muted-foreground"
                                    >
                                        <X className="h-4 w-4" />
                                    </button>
                                )}
                            </div>

                            {/* Search Results Dropdown */}
                            {showPatientResults && searchResults.length > 0 && (
                                <div className="absolute z-50 w-full mt-2 bg-card border border-border/50 rounded-2xl shadow-premium overflow-hidden animate-in fade-in slide-in-from-top-2">
                                    <div className="p-2 border-b border-border/10 bg-accent/10 px-4">
                                        <span className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">Pacientes Encontrados</span>
                                    </div>
                                    <div className="max-h-60 overflow-y-auto">
                                        {searchResults.map(p => (
                                            <button
                                                key={p.id}
                                                type="button"
                                                onClick={() => handleSelectPatient(p)}
                                                className="w-full flex items-center justify-between p-4 hover:bg-primary/5 text-left border-b border-border/5 last:border-0 transition-colors group"
                                            >
                                                <div className="flex items-center gap-3">
                                                    <div className="p-2 rounded-xl bg-primary/10 text-primary group-hover:bg-primary group-hover:text-primary-foreground transition-all">
                                                        <User className="h-4 w-4" />
                                                    </div>
                                                    <div>
                                                        <p className="font-black text-foreground uppercase leading-none">{p.full_name}</p>
                                                        <p className="text-[10px] text-muted-foreground font-bold mt-1">CPF: {p.cpf || "N/A"} | SUS: {p.sus || "N/A"} {p.municipio ? `| ${p.municipio}` : ''}</p>
                                                    </div>
                                                </div>
                                                <Badge variant="outline" className="rounded-lg text-[9px] font-black uppercase tracking-tighter">Selecionar</Badge>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {formData.patient_id && (
                                <div className="mt-2 flex items-center gap-2 px-4 py-2 bg-emerald-500/10 border border-emerald-500/20 rounded-xl">
                                    <div className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                                    <span className="text-xs font-bold text-emerald-600 uppercase tracking-widest">Paciente Vinculado ao Sistema</span>
                                </div>
                            )}
                        </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <div className="space-y-2">
                            <Label className="text-sm font-bold ml-1">CPF</Label>
                            <Input
                                placeholder="000.000.000-00"
                                className="rounded-2xl h-12 bg-accent/20 border-border/40 focus:ring-primary/20"
                                value={formData.cpf}
                                inputMode="numeric"
                                onChange={(e) => setFormData({ ...formData, cpf: maskCPF(e.target.value) })}
                            />
                        </div>

                        <div className="space-y-2">
                            <Label className="text-sm font-bold ml-1">Nº Cartão SUS</Label>
                            <Input
                                placeholder="000 0000 0000 0000"
                                className="rounded-2xl h-12 bg-accent/20 border-border/40 focus:ring-primary/20"
                                value={maskCNS(formData.sus_card)}
                                inputMode="numeric"
                                onChange={(e) => setFormData({ ...formData, sus_card: soDigitos(e.target.value).slice(0, 15) })}
                            />
                        </div>

                        <div className="space-y-2">
                            <Label className="text-sm font-bold ml-1 flex items-center gap-1.5">
                                <Phone className="h-3.5 w-3.5" />
                                Telefone
                            </Label>
                            <Input
                                placeholder="(99) 99999-9999"
                                className="rounded-2xl h-12 bg-accent/20 border-border/40 focus:ring-primary/20"
                                value={formData.phone}
                                inputMode="numeric"
                                onChange={(e) => setFormData({ ...formData, phone: maskTel(e.target.value) })}
                            />
                        </div>
                    </div>

                    {/* Agendamento */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <div className="space-y-2">
                            <Label className="text-sm font-bold ml-1 flex items-center gap-1.5">
                                <Stethoscope className="h-3.5 w-3.5" />
                                Médico Solicitado *
                            </Label>
                            <Select value={formData.doctor_id} onValueChange={(val) => setFormData({ ...formData, doctor_id: val })}>
                                <SelectTrigger className="w-full rounded-2xl !h-12 bg-accent/20 border-border/40 font-medium">
                                    <SelectValue placeholder="Selecione..." />
                                </SelectTrigger>
                                <SelectContent>
                                    {doctors.map(doc => (
                                        <SelectItem key={doc.id} value={doc.id}>{doc.name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-2">
                            <Label className="text-sm font-bold ml-1 flex items-center gap-1.5">
                                <CalendarIcon className="h-3.5 w-3.5" />
                                Data da Consulta *
                            </Label>
                            <Popover>
                                <PopoverTrigger asChild>
                                    <Button
                                        variant={"outline"}
                                        className={cn(
                                            "w-full rounded-2xl h-12 bg-accent/20 border-border/40 justify-start text-left font-normal",
                                            !formData.date && "text-muted-foreground"
                                        )}
                                    >
                                        <CalendarIcon className="mr-2 h-4 w-4" />
                                        {formData.date ? format(formData.date, "dd/MM/yyyy") : <span>Selecione a data</span>}
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0 rounded-3xl border-border/40 shadow-premium" align="start">
                                    <Calendar
                                        mode="single"
                                        selected={formData.date}
                                        onSelect={(date) => date && setFormData({ ...formData, date })}
                                        initialFocus
                                        locale={ptBR}
                                    />
                                </PopoverContent>
                            </Popover>
                        </div>

                        <div className="space-y-2">
                            <Label className="text-sm font-bold ml-1 flex items-center gap-1.5">
                                <UserCheck className="h-3.5 w-3.5" />
                                Recepcionista *
                            </Label>
                            <Select value={formData.receptionist_name} onValueChange={(val) => setFormData({ ...formData, receptionist_name: val })} disabled={!!daConta && !podeTrocar}>
                                <SelectTrigger className="w-full rounded-2xl !h-12 bg-accent/20 border-border/40 font-medium">
                                    <SelectValue placeholder="Selecione..." />
                                </SelectTrigger>
                                <SelectContent>
                                    {receptionists.map(rec => (
                                        <SelectItem key={rec.id} value={rec.name}>{rec.name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>

                    {availability && (
                        <div className={cn(
                            "p-6 rounded-[2rem] border transition-all duration-500 flex items-center justify-between group",
                            availability.available > 0
                                ? "bg-emerald-500/10 border-emerald-500/20"
                                : "bg-red-500/10 border-red-500/20"
                        )}>
                            <div className="flex items-center gap-4">
                                <div className={cn(
                                    "p-3 rounded-2xl shadow-premium",
                                    availability.available > 0 ? "bg-emerald-500 text-white" : "bg-red-500 text-white"
                                )}>
                                    <CalendarIcon className="h-5 w-5" />
                                </div>
                                <div className="space-y-1">
                                    <p className="font-black text-foreground uppercase tracking-tight text-lg">Vagas para este dia</p>
                                    <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest">
                                        Total: <span className="text-foreground">{availability.max}</span> | Já agendados: <span className="text-foreground">{availability.scheduled}</span>
                                    </p>
                                </div>
                            </div>
                            <div className="text-right">
                                <span className={cn(
                                    "text-4xl font-black font-space block leading-none",
                                    availability.available > 0 ? "text-emerald-500" : "text-red-500"
                                )}>
                                    {availability.available}
                                </span>
                                <span className="text-[10px] font-black uppercase text-muted-foreground tracking-widest">Disponíveis</span>
                            </div>
                        </div>
                    )}

                    <Button
                        type="submit"
                        disabled={isSaving || availability?.available === 0}
                        className="w-full h-16 rounded-[1.5rem] bg-indigo-600 hover:bg-indigo-700 text-white font-black uppercase tracking-widest text-sm shadow-premium transition-all duration-300 disabled:opacity-50"
                    >
                        {isSaving ? <Loader2 className="h-5 w-5 mr-3 animate-spin" /> : <Save className="h-5 w-5 mr-3" />}
                        {isSaving ? "AGENDANDO..." : "CONFIRMAR AGENDAMENTO"}
                    </Button>
                </form>
            </CardContent>
            {confirmado && <AgendamentoConfirmado dados={confirmado} fechar={() => setConfirmado(null)} />}
        </Card>
    )
}

// Cartão de sucesso exibido depois que o agendamento é gravado
function AgendamentoConfirmado({
    dados, fechar,
}: {
    dados: { paciente: string; medico: string; data: Date; recepcionista: string; restantes: number | null }
    fechar: () => void
}) {
    useEffect(() => {
        const tecla = (e: KeyboardEvent) => { if (e.key === "Escape" || e.key === "Enter") { e.preventDefault(); fechar() } }
        window.addEventListener("keydown", tecla)
        return () => window.removeEventListener("keydown", tecla)
    }, [fechar])

    const linhas = [
        { icone: User, rotulo: "Paciente", valor: dados.paciente },
        { icone: Stethoscope, rotulo: "Médico", valor: dados.medico },
        { icone: CalendarDays, rotulo: "Data", valor: format(dados.data, "EEEE, dd 'de' MMMM", { locale: ptBR }) },
        { icone: UserCheck, rotulo: "Recepcionista", valor: dados.recepcionista },
    ]

    return createPortal(
        <div className="fixed inset-0 z-[150] grid place-items-center p-4">
            <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-[3px] animate-in fade-in duration-200" onClick={fechar} />
            <div role="dialog" aria-modal="true" aria-labelledby="agendado-titulo" className="relative w-full max-w-md rounded-3xl bg-white shadow-[0_24px_80px_-12px_rgba(15,23,42,0.45)] overflow-hidden animate-in fade-in zoom-in-95 slide-in-from-bottom-3 duration-300">
                <div className="relative bg-gradient-to-br from-emerald-500 to-teal-600 px-6 pt-8 pb-14 text-center text-white">
                    <div className="relative mx-auto h-16 w-16">
                        <span className="absolute inset-0 rounded-full bg-white/30 animate-ping [animation-iteration-count:2]" />
                        <span className="relative grid place-items-center h-16 w-16 rounded-full bg-white text-emerald-600 shadow-lg animate-in zoom-in-50 duration-500">
                            <Check className="h-8 w-8" strokeWidth={3} />
                        </span>
                    </div>
                    <h2 id="agendado-titulo" className="mt-4 text-xl font-bold">Consulta agendada!</h2>
                    <p className="text-sm text-white/85 mt-1">O agendamento já aparece no Quadro de Controle.</p>
                </div>

                <div className="-mt-8 mx-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm divide-y divide-slate-100">
                    {linhas.map(({ icone: Icone, rotulo, valor }) => (
                        <div key={rotulo} className="flex items-center gap-3 px-4 py-3">
                            <Icone className="h-4 w-4 text-slate-400 shrink-0" />
                            <span className="text-xs text-slate-500 w-24 shrink-0">{rotulo}</span>
                            <span className="block min-w-0 text-sm font-semibold text-slate-900 truncate first-letter:uppercase" title={valor}>{valor}</span>
                        </div>
                    ))}
                </div>

                {dados.restantes !== null && (
                    <p className={cn(
                        "mx-5 mt-3 text-xs font-semibold rounded-xl px-3 py-2 text-center",
                        dados.restantes > 0 ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700",
                    )}>
                        {dados.restantes > 0
                            ? `Restam ${dados.restantes} ${dados.restantes === 1 ? "vaga" : "vagas"} para este médico neste dia.`
                            : "Esta foi a última vaga deste médico neste dia."}
                    </p>
                )}

                <div className="p-5">
                    <button
                        autoFocus
                        onClick={fechar}
                        className="w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-sm shadow-emerald-600/20 transition-all active:scale-[0.98]"
                    >
                        <Plus className="h-4 w-4" />
                        Novo agendamento
                    </button>
                </div>
            </div>
        </div>,
        document.body,
    )
}
