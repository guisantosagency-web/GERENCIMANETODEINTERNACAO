"use client"

import { useEffect, useRef, useState } from "react"
import { format } from "date-fns"
import { ptBR } from "date-fns/locale"
import { Check, Loader2, Siren, User, X, Zap } from "lucide-react"
import { useAuth } from "@/lib/auth-context"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { OPCOES_PRIORIDADE, SEM_PRIORIDADE, TIPOS_CONSULTA } from "@/lib/consultorio"
import { searchMasterPatients, upsertMasterPatient, type MasterPatient } from "@/lib/patient-search"
import { avisar, confirmar } from "@/lib/feedback"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import { ICONES, Selo } from "@/components/pagina"
import { Secao } from "@/components/central-dashboards/ui"

// Encaixe de emergência: paciente de consulta ou retorno lançado sem ocupar vaga do médico.
// Junta o agendamento (paciente, médico, recepcionista) com a chegada (tipo e prioridade):
// ao encaixar, o paciente já entra na fila do consultório pela ordem de chegada.
// O painel da TV chama normalmente — nada sobre "encaixe" aparece lá.

const VAZIO = { patient_name: "", cpf: "", sus_card: "", phone: "", doctor_id: "", receptionist_name: "" }

export function EncaixeEmergencia({ aberto, fechar, onEncaixado, modulo = "Consulta" }: {
    modulo?: "Consulta" | "Retorno"
    aberto: boolean
    fechar: () => void
    onEncaixado?: (doctorId: string) => void
}) {
    const { user, doctors, receptionists, addConsultation } = useAuth()

    // Recepcionista da conta logada (pelo usuário; se não achar, pelo nome).
    // Admin não é recepcionista cadastrada: nesse caso a escolha continua manual.
    const daConta = receptionists.find(r => r.username === user?.username)
        || receptionists.find(r => r.name.trim().toUpperCase() === (user?.name || "").trim().toUpperCase())
    // Só o administrador pode lançar em nome de outra recepcionista
    const podeTrocar = user?.role === "admin"
    const [form, setForm] = useState(VAZIO)
    const tipoDoModulo = modulo === "Retorno" ? "Retorno" : "Primeira Consulta"
    const [tipo, setTipo] = useState<string>(tipoDoModulo)
    const [prioridade, setPrioridade] = useState(SEM_PRIORIDADE)
    const [busca, setBusca] = useState("")
    const [resultados, setResultados] = useState<MasterPatient[]>([])
    const [mostrarResultados, setMostrarResultados] = useState(false)
    const [vinculado, setVinculado] = useState(false)
    const [salvando, setSalvando] = useState(false)

    // Começa limpo a cada abertura
    useEffect(() => {
        if (!aberto) return
        setForm({ ...VAZIO, receptionist_name: daConta?.name || "" }); setTipo(tipoDoModulo); setPrioridade(SEM_PRIORIDADE)
        setBusca(""); setResultados([]); setVinculado(false)
    }, [aberto]) // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (busca.length < 3 || vinculado) { setResultados([]); return }
        const t = setTimeout(() => { searchMasterPatients(busca).then(setResultados).catch(() => {}) }, 300)
        return () => clearTimeout(t)
    }, [busca, vinculado])

    // Elemento que abriu o modal, para devolver o foco ao fechar (lido antes do autoFocus do campo)
    const origem = useRef<HTMLElement | null>(null)
    const estavaAberto = useRef(false)
    if (aberto && !estavaAberto.current && typeof document !== "undefined") origem.current = document.activeElement as HTMLElement | null
    estavaAberto.current = aberto

    if (!aberto) return null

    const alterado = !!(form.patient_name || form.cpf || form.sus_card || form.phone || form.doctor_id) || prioridade !== SEM_PRIORIDADE
    const tentarFechar = async () => {
        if (salvando) return
        if (alterado && !(await confirmar({ titulo: "Sair sem salvar?", mensagem: "Os dados do encaixe serão descartados.", confirmarTexto: "Descartar", perigo: true }))) return
        fechar()
    }

    const escolher = (p: MasterPatient) => {
        setForm(f => ({ ...f, patient_name: p.full_name, cpf: p.cpf || "", sus_card: p.sus || "", phone: (p as { telefone?: string }).telefone || "" }))
        setBusca(p.full_name)
        setVinculado(true)
        setMostrarResultados(false)
    }

    const encaixar = async () => {
        if (!form.patient_name.trim() || !form.doctor_id || !form.receptionist_name) {
            avisar("Preencha o nome do paciente, o médico e a recepcionista.", "aviso")
            return
        }
        setSalvando(true)
        try {
            const hoje = format(new Date(), "yyyy-MM-dd")
            const r = await addConsultation(
                { ...form, patient_name: form.patient_name.toUpperCase(), date: hoje },
                { encaixe: { tipo_consulta: tipo, priority: prioridade } },
            )
            if (!r.success) { avisar(r.message, "erro"); return }
            upsertMasterPatient({
                full_name: form.patient_name.toUpperCase(),
                cpf: form.cpf || undefined,
                sus: form.sus_card || undefined,
                telefone: form.phone || undefined,
                origem_cadastro: "consulta",
            }).catch(() => {})
            const medico = doctors.find(d => String(d.id) === String(form.doctor_id))?.name
            avisar(`${form.patient_name.toUpperCase()} encaixado(a) na fila de ${medico ?? "o médico"}.`, "sucesso")
            onEncaixado?.(form.doctor_id)
            fechar()
        } catch {
            avisar("Não foi possível lançar o encaixe. Verifique a conexão e tente de novo.", "erro")
        } finally {
            setSalvando(false)
        }
    }

    const campo = "h-10 rounded-lg !bg-card border border-input text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    const seletor = "w-full !h-10 rounded-lg !bg-card border border-input text-foreground"
    const rotulo = "text-sm font-medium"

    return (
        <Dialog open onOpenChange={v => { if (!v) tentarFechar() }}>
            <DialogContent
                showCloseButton={false}
                aria-describedby={undefined}
                onCloseAutoFocus={e => { e.preventDefault(); if (origem.current?.isConnected) origem.current.focus() }}
                className="block w-[calc(100%-2rem)] sm:max-w-5xl max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-xl bg-card p-0"
            >
                <header className="sticky top-0 z-30 flex items-start gap-3 px-4 sm:px-5 py-4 bg-card border-b">
                    <Selo icon={ICONES.urgencia} />
                    <div className="flex-1 min-w-0">
                        <DialogTitle className="text-base font-semibold text-foreground">Encaixe de emergência</DialogTitle>
                        <p className="text-sm text-muted-foreground mt-0.5">
                            Não ocupa vaga do médico. O paciente entra hoje ({format(new Date(), "dd/MM", { locale: ptBR })}) na fila do consultório pela ordem de chegada.
                        </p>
                    </div>
                    <button onClick={tentarFechar} disabled={salvando} aria-label="Fechar" className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
                        <X className="h-5 w-5" />
                    </button>
                </header>

                <div className="p-4 sm:p-5 grid gap-4 items-start lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] bg-background">
                    {/* Paciente */}
                    <Secao icon={ICONES.paciente} titulo="Paciente">
                      <div className="space-y-4">
                        <div className="relative space-y-1.5">
                            <Label className={rotulo}>Nome completo *</Label>
                            <div className="relative">
                                <Input
                                    autoFocus
                                    placeholder="Digite para buscar no cadastro ou lançar novo"
                                    className={cn(campo, "pr-10 uppercase")}
                                    value={busca}
                                    onChange={e => {
                                        const v = e.target.value.toUpperCase()
                                        setBusca(v); setVinculado(false); setMostrarResultados(true)
                                        setForm(f => ({ ...f, patient_name: v, ...(vinculado ? { cpf: "", sus_card: "", phone: "" } : {}) }))
                                    }}
                                    onFocus={() => setMostrarResultados(true)}
                                    onBlur={() => setTimeout(() => setMostrarResultados(false), 150)}
                                />
                                {busca && (
                                    <button type="button" onClick={() => { setBusca(""); setVinculado(false); setForm(f => ({ ...f, patient_name: "", cpf: "", sus_card: "", phone: "" })) }} aria-label="Limpar" className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-muted-foreground hover:text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
                                        <X className="h-4 w-4" />
                                    </button>
                                )}
                            </div>
                            {mostrarResultados && resultados.length > 0 && (
                                <div className="absolute z-20 w-full mt-1 bg-popover border rounded-lg shadow-md overflow-hidden">
                                    <div className="max-h-56 overflow-y-auto">
                                        {resultados.map(p => (
                                            <button
                                                key={p.id}
                                                type="button"
                                                onMouseDown={e => e.preventDefault()}
                                                onClick={() => escolher(p)}
                                                className="w-full flex items-center gap-3 px-4 py-3 hover:bg-muted text-left border-b last:border-0 outline-none focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                                            >
                                                <User className="h-4 w-4 text-muted-foreground shrink-0" />
                                                <span className="min-w-0">
                                                    <span className="block text-sm font-semibold text-foreground truncate">{p.full_name}</span>
                                                    <span className="block text-xs text-muted-foreground truncate">CPF {p.cpf || "—"} · SUS {p.sus || "—"}</span>
                                                </span>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}
                            {vinculado && (
                                <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-700"><Check aria-hidden className="h-3.5 w-3.5 shrink-0" />Paciente encontrado no cadastro — dados preenchidos.</p>
                            )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            {([
                                { k: "cpf", r: "CPF", ph: "000.000.000-00" },
                                { k: "sus_card", r: "Cartão SUS", ph: "000 0000 0000 0000" },
                                { k: "phone", r: "Telefone", ph: "(99) 99999-9999" },
                            ] as const).map(f => (
                                <div key={f.k} className="space-y-1.5">
                                    <Label className={rotulo}>{f.r}</Label>
                                    <Input className={campo} placeholder={f.ph} value={form[f.k]} onChange={e => setForm(prev => ({ ...prev, [f.k]: e.target.value }))} />
                                </div>
                            ))}
                        </div>
                      </div>
                    </Secao>

                    {/* Atendimento */}
                    <Secao icon={ICONES.medico} titulo="Atendimento">
                      <div className="space-y-4">
                        <div className="grid grid-cols-1 gap-4">
                            <div className="space-y-1.5">
                                <Label className={rotulo}>Médico *</Label>
                                <Select value={form.doctor_id} onValueChange={v => setForm(f => ({ ...f, doctor_id: v }))}>
                                    <SelectTrigger className={seletor}><SelectValue placeholder="Selecione o médico" /></SelectTrigger>
                                    <SelectContent className="z-[300]">
                                        {doctors.map(d => <SelectItem key={d.id} value={String(d.id)}>{d.name}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-1.5">
                                <Label className={rotulo}>Recepcionista *</Label>
                                <Select value={form.receptionist_name} onValueChange={v => setForm(f => ({ ...f, receptionist_name: v }))} disabled={!!daConta && !podeTrocar}>
                                    <SelectTrigger className={seletor}><SelectValue placeholder="Selecione" /></SelectTrigger>
                                    <SelectContent className="z-[300]">
                                        {receptionists.map(r => <SelectItem key={r.id} value={r.name}>{r.name}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                                {daConta && <p className="text-xs text-muted-foreground">{podeTrocar ? "Preenchido pela sua conta. Como administrador, você pode trocar." : "Preenchido pela sua conta."}</p>}
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <Label className={rotulo}>Tipo</Label>
                            <div className="min-h-10 px-3 rounded-lg bg-muted border flex items-center text-sm font-semibold text-secondary-foreground">
                                {tipoDoModulo}
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <Label className={rotulo}>Prioridade</Label>
                            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Prioridade">
                                {OPCOES_PRIORIDADE.map(o => {
                                    const ativo = prioridade === o.value
                                    const prio = o.value !== SEM_PRIORIDADE
                                    return (
                                        <button
                                            key={o.value}
                                            type="button"
                                            role="radio"
                                            aria-checked={ativo}
                                            onClick={() => setPrioridade(o.value)}
                                            className={cn(
                                                "h-10 rounded-lg text-sm font-semibold border inline-flex items-center justify-center gap-1.5 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                                                ativo
                                                    ? prio ? "bg-amber-100 border-amber-600 text-amber-900" : "bg-brand-soft border-primary text-brand-strong"
                                                    : "bg-card border-input text-secondary-foreground hover:bg-muted",
                                            )}
                                        >
                                            {ativo ? <Check aria-hidden className="h-3.5 w-3.5" /> : prio && <Zap className="h-3.5 w-3.5" />}
                                            {o.label}
                                        </button>
                                    )
                                })}
                            </div>
                        </div>
                      </div>
                    </Secao>
                </div>

                <footer className="sticky bottom-0 flex flex-col-reverse sm:flex-row sm:justify-end gap-2 px-4 sm:px-5 py-3 bg-card border-t">
                    <button onClick={tentarFechar} disabled={salvando} className="h-10 px-4 rounded-lg text-sm font-medium border border-input bg-card text-foreground hover:bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
                        Cancelar
                    </button>
                    <button
                        onClick={encaixar}
                        disabled={salvando}
                        className="h-10 px-5 rounded-lg text-sm font-semibold text-primary-foreground bg-primary hover:bg-brand-strong inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    >
                        {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Siren className="h-4 w-4" />}
                        {salvando ? "Encaixando" : "Encaixar paciente"}
                    </button>
                </footer>
            </DialogContent>
        </Dialog>
    )
}
