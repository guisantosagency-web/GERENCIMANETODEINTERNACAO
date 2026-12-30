"use client"

import { useState, useMemo, useEffect, useRef } from "react"
import { maskCPF, maskCNS, maskTel, soDigitos } from "@/lib/mascaras"
import { createPortal } from "react-dom"
import { acharVaga, doModulo, type ModuloConsulta } from "@/lib/modulo-consulta"
import { useAuth } from "@/lib/auth-context"
import { Bloco, Grade, ICONES } from "@/components/pagina"
import { Secao } from "@/components/central-dashboards/ui"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { CalendarIcon, Save, UserCheck, Phone, FileText, Stethoscope, Search, User, X, Check, Loader2, CalendarDays, Plus } from "lucide-react"
import { format, startOfToday } from "date-fns"
import { ptBR } from "date-fns/locale"
import { ListaBusca } from "@/components/lista-busca"
import { CalendarioVagas } from "@/components/calendario-vagas"
import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { searchMasterPatients, upsertMasterPatient } from "@/lib/patient-search"
import type { MasterPatient } from "@/lib/patient-search"

import { avisar, confirmar } from "@/lib/feedback"
import { mesmoPaciente } from "@/lib/regras-exames"
import { BotaoOcupado } from "@/components/listagem"
export function ConsultationForm({ modulo = "Consulta" }: { modulo?: ModuloConsulta }) {
    const retorno = modulo === "Retorno"
    const { user, doctors, receptionists, addConsultation, doctorSlots, consultations, patients, isLoading } = useAuth()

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
    const [tentouEnviar, setTentouEnviar] = useState(false)
    const [buscando, setBuscando] = useState(false)
    const [erroBusca, setErroBusca] = useState(false)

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
        let vivo = true
        setErroBusca(false)
        setBuscando(nameSearch.length >= 3)
        const fetchResults = async () => {
            if (nameSearch.length < 3) {
                setSearchResults([])
                return
            }
            try {
                const results = await searchMasterPatients(nameSearch)
                if (vivo) setSearchResults(results)
            } catch (e) {
                if (vivo) { setSearchResults([]); setErroBusca(true) }
            } finally {
                if (vivo) setBuscando(false)
            }
        }
        
        const timeoutId = setTimeout(fetchResults, 300)
        return () => { vivo = false; clearTimeout(timeoutId) }
    }, [nameSearch])

    const cadastroEscolhido = useRef(false)

    const handleSelectPatient = (p: any) => {
        cadastroEscolhido.current = true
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
        cadastroEscolhido.current = false
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (isSaving) return
        setTentouEnviar(true)
        if (!formData.patient_name || !formData.doctor_id || !formData.receptionist_name) {
            avisar("Preencha os campos obrigatórios!")
            return
        }

        const dia = format(formData.date, "yyyy-MM-dd")
        const esse = { patient_name: formData.patient_name, cpf: formData.cpf, sus: formData.sus_card }
        const repetido = consultations.some(c => c.date === dia && String(c.doctor_id) === String(formData.doctor_id) && doModulo(c, modulo)
            && mesmoPaciente({ patient_name: c.patient_name, cpf: c.cpf, sus: c.sus_card }, esse))
        if (repetido && !(await confirmar(`${formData.patient_name} já está marcado(a) com este médico em ${format(formData.date, "dd/MM")}. Marcar de novo? Vai ocupar outra vaga.`))) return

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
                setTentouEnviar(false)
            } else {
                avisar(result.message, "erro")
            }
        } catch (error) {
            avisar("Erro ao realizar agendamento.", "erro")
        } finally {
            setIsSaving(false)
        }
    }

    // Calculate available slots for selected doctor and date
    const vagasDe = (dia: Date) => {
        if (!formData.doctor_id || !dia) return null
        const dateStr = format(dia, "yyyy-MM-dd")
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

    const availability = vagasDe(formData.date)

    const medicoEscolhido = doctors.find(d => String(d.id) === String(formData.doctor_id))?.name
    const resumo = [
        { icon: ICONES.paciente, rotulo: "Paciente", valor: formData.patient_name },
        { icon: ICONES.medico, rotulo: "Médico", valor: medicoEscolhido },
        { icon: ICONES.data, rotulo: "Data", valor: format(formData.date, "EEE, dd/MM/yyyy", { locale: ptBR }) },
        { icon: ICONES.recepcionista, rotulo: "Recepcionista", valor: formData.receptionist_name },
    ]

    return (
        <div className="space-y-4">
            <form onSubmit={handleSubmit} noValidate>
                <Grade>
                    <Bloco largura={8}>
                        <Secao icon={ICONES.paciente} titulo="Paciente" detalhe="Cadastre um novo ou selecione um existente do sistema">
                            <div className="space-y-4">
                        <div className="space-y-2 relative">
                            <Label className="text-sm font-medium">Nome Completo do Paciente *</Label>
                            <div className="relative">
                                <Input
                                    placeholder="Comece a digitar para buscar ou cadastrar novo..."
                                    className="h-10 rounded-lg bg-card pr-10"
                                    value={nameSearch || formData.patient_name}
                                    onChange={(e) => {
                                        const val = e.target.value.toUpperCase()
                                        setNameSearch(val)
                                        // Nome redigitado: os documentos do cadastro anterior não valem mais
                                        const limpar = cadastroEscolhido.current
                                        cadastroEscolhido.current = false
                                        setFormData({ ...formData, patient_name: val, patient_id: undefined, ...(limpar ? { cpf: "", sus_card: "", phone: "" } : {}) })
                                        setShowPatientResults(true)
                                    }}
                                    onFocus={() => setShowPatientResults(true)}
                                    required
                                    aria-label="Nome completo do paciente"
                                    aria-invalid={tentouEnviar && !formData.patient_name}
                                />
                                {nameSearch && (
                                    <button
                                        type="button"
                                        onClick={clearSelectedPatient}
                                        aria-label="Limpar paciente"
                                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-md hover:bg-muted text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                                    >
                                        <X className="h-4 w-4" />
                                    </button>
                                )}
                            </div>

                            {tentouEnviar && !formData.patient_name && <p role="alert" className="text-xs font-medium text-destructive">Informe o nome do paciente.</p>}
                            {nameSearch.length >= 3 && !formData.patient_id && (
                                <p role="status" className={cn("flex items-center gap-1.5 text-xs", erroBusca ? "text-destructive" : "text-muted-foreground")}>
                                    {buscando ? <><Loader2 aria-hidden className="h-3.5 w-3.5 animate-spin" /> Buscando pacientes...</>
                                        : erroBusca ? "Não foi possível buscar. Continue digitando para tentar de novo."
                                        : searchResults.length === 0 ? "Nenhum cadastro encontrado. Será um novo paciente." : null}
                                </p>
                            )}

                            {/* Search Results Dropdown */}
                            {showPatientResults && searchResults.length > 0 && (
                                <div className="absolute z-50 w-full mt-1 bg-popover border rounded-lg shadow-md overflow-hidden">
                                    <div className="py-2 px-4 border-b bg-muted">
                                        <span className="text-xs font-medium text-muted-foreground">Pacientes encontrados</span>
                                    </div>
                                    <div className="max-h-60 overflow-y-auto">
                                        {searchResults.map(p => (
                                            <button
                                                key={p.id}
                                                type="button"
                                                onClick={() => handleSelectPatient(p)}
                                                className="w-full flex items-center justify-between gap-3 px-4 py-3 hover:bg-muted text-left border-b last:border-0 transition-colors outline-none focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                                            >
                                                <div className="flex min-w-0 items-center gap-3">
                                                    <div className="shrink-0 text-muted-foreground">
                                                        <User className="h-4 w-4" />
                                                    </div>
                                                    <div>
                                                        <p className="text-sm font-semibold text-foreground">{p.full_name}</p>
                                                        <p className="text-xs text-muted-foreground mt-1">CPF: {p.cpf || "N/A"} | SUS: {p.sus || "N/A"} {p.municipio ? `| ${p.municipio}` : ''}</p>
                                                    </div>
                                                </div>
                                                <Badge variant="outline" className="rounded-md text-xs font-medium">Selecionar</Badge>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {formData.patient_id && (
                                <div className="mt-2 flex items-center gap-2 text-emerald-700">
                                    <div className="hidden" />
                                    <span className="inline-flex items-center gap-1.5 text-xs font-medium"><Check aria-hidden className="h-3.5 w-3.5" />Paciente vinculado ao sistema</span>
                                </div>
                            )}
                        </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                        <div className="space-y-2">
                            <Label className="text-sm font-medium">CPF</Label>
                            <Input
                                placeholder="000.000.000-00"
                                className="h-10 rounded-lg bg-card"
                                value={formData.cpf}
                                inputMode="numeric"
                                onChange={(e) => setFormData({ ...formData, cpf: maskCPF(e.target.value) })}
                            />
                        </div>

                        <div className="space-y-2">
                            <Label className="text-sm font-medium">Nº Cartão SUS</Label>
                            <Input
                                placeholder="000 0000 0000 0000"
                                className="h-10 rounded-lg bg-card"
                                value={maskCNS(formData.sus_card)}
                                inputMode="numeric"
                                onChange={(e) => setFormData({ ...formData, sus_card: soDigitos(e.target.value).slice(0, 15) })}
                            />
                        </div>

                        <div className="space-y-2">
                            <Label className="text-sm font-medium flex items-center gap-1.5">
                                <Phone className="h-3.5 w-3.5" />
                                Telefone
                            </Label>
                            <Input
                                placeholder="(99) 99999-9999"
                                className="h-10 rounded-lg bg-card"
                                value={formData.phone}
                                inputMode="numeric"
                                onChange={(e) => setFormData({ ...formData, phone: maskTel(e.target.value) })}
                            />
                        </div>
                    </div>
                            </div>
                        </Secao>

                        <Secao icon={ICONES.data} titulo={retorno ? "Médico e data do retorno" : "Médico e data da 1ª consulta"} detalhe={format(formData.date, "EEEE, d 'de' MMMM", { locale: ptBR })}>
                            <div className="mb-4 max-w-md">
                                <ListaBusca
                                    valor={medicoEscolhido || ""}
                                    opcoes={doctors.map(d => d.name)}
                                    onChange={nome => setFormData(f => ({ ...f, doctor_id: String(doctors.find(d => d.name === nome)?.id ?? "") }))}
                                    placeholder="Escolha o médico para ver as vagas *"
                                    buscaPlaceholder="Digite o nome do médico..."
                                    vazio="Nenhum médico encontrado."
                                    largura={420}
                                    className="h-11"
                                />
                                {tentouEnviar && !formData.doctor_id && <p role="alert" className="mt-1 text-xs font-medium text-destructive">Selecione o médico.</p>}
                                {!isLoading && doctors.length === 0 && <p className="mt-1 text-xs text-muted-foreground">Nenhum médico cadastrado.</p>}
                            </div>
                            <CalendarioVagas valor={formData.date} onChange={(date) => setFormData(f => ({ ...f, date }))} vagas={vagasDe} />
                        </Secao>
                    </Bloco>

                    <Bloco largura={4} className="md:col-span-12 xl:sticky xl:top-20">
                        <div className="rounded-3xl bg-primary p-5 text-primary-foreground" role="status">
                            <p className="text-sm font-semibold">Vagas para este dia</p>
                            {availability ? (
                                <>
                                    <p className="mt-3 flex items-baseline gap-2">
                                        <span className="text-6xl font-semibold tabular-nums leading-none">{availability.available}</span>
                                        <span className="text-sm text-white/85">{availability.available > 0 ? "Disponíveis" : "Lotado"}</span>
                                    </p>
                                    <div aria-hidden className="mt-4 h-2 rounded-full bg-white/25 overflow-hidden">
                                        <div className="h-full rounded-full bg-white" style={{ width: `${availability.max ? Math.min(100, (availability.scheduled / availability.max) * 100) : 0}%` }} />
                                    </div>
                                    <p className="mt-2 text-xs text-white/85">Total: {availability.max} | Já agendados: {availability.scheduled}</p>
                                </>
                            ) : <p className="mt-2 text-sm text-white/85">Escolha o médico para ver as vagas.</p>}
                        </div>
                        <Secao icon={ICONES.formulario} titulo="Resumo">
                            <div className="space-y-4">
                                <dl className="space-y-2">
                                    {resumo.filter(r => r.rotulo !== "Recepcionista").map(r => (
                                        <div key={r.rotulo} className="flex items-start gap-3 rounded-2xl bg-muted p-3">
                                            <r.icon aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                                            <div className="min-w-0">
                                                <dt className="text-xs text-muted-foreground">{r.rotulo}</dt>
                                                <dd className={cn("text-sm break-words", r.valor ? "font-semibold text-foreground" : "text-muted-foreground")}>{r.valor || "A preencher"}</dd>
                                            </div>
                                        </div>
                                    ))}
                                </dl>

                                <div className="space-y-2">
                                    <Label className="text-sm font-medium flex items-center gap-1.5"><UserCheck className="h-3.5 w-3.5" />Recepcionista *</Label>
                                    <Select value={formData.receptionist_name} onValueChange={(val) => setFormData({ ...formData, receptionist_name: val })} disabled={!!daConta && !podeTrocar}>
                                        <SelectTrigger aria-label="Recepcionista" className="w-full !h-10 bg-card"><SelectValue placeholder="Selecione..." /></SelectTrigger>
                                        <SelectContent>
                                            {receptionists.map(rec => (<SelectItem key={rec.id} value={rec.name}>{rec.name}</SelectItem>))}
                                        </SelectContent>
                                    </Select>
                                    {tentouEnviar && !formData.receptionist_name && <p role="alert" className="text-xs font-medium text-destructive">Selecione a recepcionista.</p>}
                                </div>

                    <BotaoOcupado
                        type="submit"
                        ocupado={isSaving}
                        textoOcupado="Agendando..."
                        disabled={availability?.available === 0}
                        className="w-full h-12 rounded-full font-semibold text-sm"
                    >
                        <Save className="h-4 w-4 mr-2" />
                        Confirmar agendamento
                    </BotaoOcupado>
                    {availability?.available === 0 && <p role="alert" className="text-center text-xs font-medium text-destructive">Sem vagas para este médico neste dia.</p>}
                            </div>
                        </Secao>
                    </Bloco>
                </Grade>
            </form>
            {confirmado && <AgendamentoConfirmado retorno={retorno} dados={confirmado} fechar={() => setConfirmado(null)} />}
        </div>
    )
}

// Cartão de sucesso exibido depois que o agendamento é gravado
function AgendamentoConfirmado({
    dados, fechar, retorno,
}: {
    dados: { paciente: string; medico: string; data: Date; recepcionista: string; restantes: number | null }
    fechar: () => void
    retorno: boolean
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
            <div className="absolute inset-0 bg-black/50 animate-in fade-in duration-200" onClick={fechar} />
            <div role="dialog" aria-modal="true" aria-labelledby="agendado-titulo" className="relative w-full max-w-md max-h-[calc(100vh-2rem)] overflow-y-auto rounded-xl border bg-card shadow-lg animate-in fade-in zoom-in-95 duration-200">
                <div className="px-5 pt-5 pb-4 text-center">
                    <span className="mx-auto grid place-items-center h-12 w-12 rounded-full bg-emerald-50 text-emerald-700">
                        <Check aria-hidden className="h-6 w-6" />
                    </span>
                    <h2 id="agendado-titulo" className="mt-3 text-base font-semibold text-foreground">{retorno ? "Retorno agendado!" : "Consulta agendada!"}</h2>
                    <p className="text-sm text-muted-foreground mt-1">O agendamento já aparece no Quadro de Controle.</p>
                </div>

                <div className="mx-5 rounded-lg border divide-y">
                    {linhas.map(({ icone: Icone, rotulo, valor }) => (
                        <div key={rotulo} className="flex min-w-0 items-center gap-3">
                            <Icone className="h-4 w-4 text-muted-foreground shrink-0" />
                            <span className="text-xs text-muted-foreground w-24 shrink-0">{rotulo}</span>
                            <span className="block min-w-0 text-sm font-semibold text-foreground truncate first-letter:uppercase" title={valor}>{valor}</span>
                        </div>
                    ))}
                </div>

                {dados.restantes !== null && (
                    <p className={cn(
                        "mx-5 mt-3 text-xs font-medium rounded-lg px-3 py-2 text-center",
                        dados.restantes > 0 ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800",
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
                        className="w-full h-10 rounded-lg bg-primary text-primary-foreground hover:bg-brand-strong text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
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
