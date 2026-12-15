"use client"

import { useEffect, useState } from "react"
import { createPortal } from "react-dom"
import { format } from "date-fns"
import { ptBR } from "date-fns/locale"
import { Loader2, Siren, User, X, Zap } from "lucide-react"
import { useAuth } from "@/lib/auth-context"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { OPCOES_PRIORIDADE, SEM_PRIORIDADE, TIPOS_CONSULTA } from "@/lib/consultorio"
import { searchMasterPatients, upsertMasterPatient, type MasterPatient } from "@/lib/patient-search"
import { avisar } from "@/lib/feedback"
import { cn } from "@/lib/utils"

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

    useEffect(() => {
        if (!aberto) return
        const tecla = (e: KeyboardEvent) => { if (e.key === "Escape" && !salvando) fechar() }
        window.addEventListener("keydown", tecla)
        return () => window.removeEventListener("keydown", tecla)
    }, [aberto, salvando, fechar])

    if (!aberto) return null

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

    const campo = "h-12 rounded-xl !bg-white border border-slate-300 shadow-sm text-slate-900 placeholder:text-slate-400 focus-visible:border-rose-500 focus-visible:ring-4 focus-visible:ring-rose-500/15"
    const seletor = "w-full !h-12 rounded-xl !bg-white border border-slate-300 shadow-sm text-slate-900"
    const rotulo = "text-[13px] font-semibold text-slate-800 ml-0.5"
    const secao = "space-y-4 rounded-2xl bg-white border border-slate-200 shadow-sm p-5"
    const titulo = "text-xs font-bold uppercase tracking-wider text-rose-700"

    return createPortal(
        <div className="fixed inset-0 z-[150] grid place-items-center p-4">
            <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-[3px] animate-in fade-in duration-200" onClick={() => !salvando && fechar()} />
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="encaixe-titulo"
                className="relative w-full max-w-4xl max-h-[calc(100vh-2rem)] overflow-y-auto rounded-3xl bg-white shadow-[0_24px_80px_-12px_rgba(15,23,42,0.45)] animate-in fade-in zoom-in-95 slide-in-from-bottom-2 duration-200"
            >
                <header className="sticky top-0 z-10 flex items-start gap-4 px-6 md:px-8 py-5 bg-gradient-to-r from-rose-600 to-orange-500">
                    <div className="h-12 w-12 shrink-0 rounded-2xl bg-white/20 ring-1 ring-white/30 text-white grid place-items-center">
                        <Siren className="h-6 w-6" />
                    </div>
                    <div className="flex-1 min-w-0">
                        <h2 id="encaixe-titulo" className="text-xl font-bold text-white">Encaixe de emergência</h2>
                        <p className="text-sm text-rose-50 mt-0.5">
                            Não ocupa vaga do médico. O paciente entra hoje ({format(new Date(), "dd/MM", { locale: ptBR })}) na fila do consultório pela ordem de chegada.
                        </p>
                    </div>
                    <button onClick={fechar} disabled={salvando} aria-label="Fechar" className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/15">
                        <X className="h-5 w-5" />
                    </button>
                </header>

                <div className="p-6 md:p-8 space-y-5 bg-slate-50">
                    {/* Paciente */}
                    <section className={secao}>
                        <h3 className={titulo}>Paciente</h3>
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
                                        setForm(f => ({ ...f, patient_name: v }))
                                    }}
                                    onFocus={() => setMostrarResultados(true)}
                                    onBlur={() => setTimeout(() => setMostrarResultados(false), 150)}
                                />
                                {busca && (
                                    <button type="button" onClick={() => { setBusca(""); setVinculado(false); setForm(f => ({ ...f, patient_name: "", cpf: "", sus_card: "", phone: "" })) }} aria-label="Limpar" className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700">
                                        <X className="h-4 w-4" />
                                    </button>
                                )}
                            </div>
                            {mostrarResultados && resultados.length > 0 && (
                                <div className="absolute z-20 w-full mt-1 bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden">
                                    <div className="max-h-56 overflow-y-auto">
                                        {resultados.map(p => (
                                            <button
                                                key={p.id}
                                                type="button"
                                                onMouseDown={e => e.preventDefault()}
                                                onClick={() => escolher(p)}
                                                className="w-full flex items-center gap-3 px-4 py-3 hover:bg-slate-50 text-left border-b border-slate-100 last:border-0"
                                            >
                                                <User className="h-4 w-4 text-slate-400 shrink-0" />
                                                <span className="min-w-0">
                                                    <span className="block text-sm font-semibold text-slate-900 truncate">{p.full_name}</span>
                                                    <span className="block text-xs text-slate-500 truncate">CPF {p.cpf || "—"} · SUS {p.sus || "—"}</span>
                                                </span>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}
                            {vinculado && (
                                <p className="ml-0.5 text-xs font-semibold text-emerald-600">Paciente encontrado no cadastro — dados preenchidos.</p>
                            )}
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-x-5 gap-y-4">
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
                    </section>

                    {/* Atendimento */}
                    <section className={secao}>
                        <h3 className={titulo}>Atendimento</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5 gap-y-4">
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
                                {daConta && <p className="ml-0.5 text-xs text-slate-500">{podeTrocar ? "Preenchido pela sua conta. Como administrador, você pode trocar." : "Preenchido pela sua conta."}</p>}
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <Label className={rotulo}>Tipo</Label>
                            <div className="h-11 px-4 rounded-xl bg-slate-100 border border-slate-200 flex items-center text-sm font-semibold text-slate-700">
                                {tipoDoModulo}
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <Label className={rotulo}>Prioridade</Label>
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-2" role="radiogroup" aria-label="Prioridade">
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
                                                "h-12 rounded-xl text-sm font-semibold border inline-flex items-center justify-center gap-1.5 transition-all",
                                                ativo
                                                    ? prio ? "bg-orange-500 border-orange-500 text-white shadow-sm" : "bg-slate-800 border-slate-800 text-white shadow-sm"
                                                    : "bg-white border-slate-300 text-slate-700 hover:border-slate-400 hover:bg-slate-50",
                                            )}
                                        >
                                            {prio && <Zap className="h-3.5 w-3.5" />}
                                            {o.label}
                                        </button>
                                    )
                                })}
                            </div>
                        </div>
                    </section>
                </div>

                <footer className="sticky bottom-0 flex flex-col-reverse sm:flex-row sm:justify-end gap-2 px-6 md:px-8 py-4 bg-white border-t border-slate-200 shadow-[0_-8px_24px_-12px_rgba(15,23,42,0.15)]">
                    <button onClick={fechar} disabled={salvando} className="h-12 px-5 rounded-xl text-sm font-semibold text-slate-700 border border-slate-300 bg-white hover:bg-slate-50">
                        Cancelar
                    </button>
                    <button
                        onClick={encaixar}
                        disabled={salvando}
                        className="h-12 px-6 rounded-xl text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 inline-flex items-center justify-center gap-2 shadow-sm shadow-rose-600/25 transition-all active:scale-[0.98] disabled:opacity-60"
                    >
                        {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Siren className="h-4 w-4" />}
                        {salvando ? "Encaixando" : "Encaixar paciente"}
                    </button>
                </footer>
            </div>
        </div>,
        document.body,
    )
}
