"use client"

import { useEffect, useMemo, useState } from "react"
import { createPortal } from "react-dom"
import { format, intervalToDuration, isValid, parseISO } from "date-fns"
import { CheckCircle2, Clock, Loader2, Megaphone, Pencil, RotateCcw, Send, Tv, UserCheck, X, Zap } from "lucide-react"
import { useAuth, type Consultation } from "@/lib/auth-context"
import { OPCOES_PRIORIDADE, SEM_PRIORIDADE, ehPrioridade } from "@/lib/consultorio"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ListaBusca } from "@/components/lista-busca"
import { estados } from "@/lib/brazil-cities"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { carregarMunicipios } from "@/components/recolhimento-dados"
import { avisar } from "@/lib/feedback"
import { cn } from "@/lib/utils"

// Chegada do paciente na recepção de consultas.
// "Confirmar chegada" abre a tela de dados complementares; ao enviar, o paciente entra
// na fila de espera do médico e a recepção vê o aviso para orientá-lo.
export function ChegadaConsulta({ consultation }: { consultation: Consultation }) {
  const { confirmarChegadaConsulta } = useAuth()
  const [aberto, setAberto] = useState<"chegada" | "dados" | null>(null)
  const [desfazendo, setDesfazendo] = useState(false)

  const desfazer = async () => {
    setDesfazendo(true)
    const r = await confirmarChegadaConsulta(consultation.id, null)
    setDesfazendo(false)
    avisar(r.success ? "Chegada desfeita." : r.message, r.success ? "info" : "erro")
  }

  if (consultation.status === "Agendado") {
    return (
      <>
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 p-3 pl-4 rounded-2xl bg-teal-50/60 border border-teal-100">
          <div className="flex items-center gap-2 text-teal-800 text-sm">
            <UserCheck className="h-4 w-4 shrink-0" />
            <span>O paciente chegou à recepção?</span>
          </div>
          <button
            onClick={() => setAberto("chegada")}
            className="h-10 px-5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-sm font-semibold flex items-center justify-center gap-2 sm:ml-auto shadow-sm shadow-teal-600/20 transition-all active:scale-[0.98]"
          >
            <CheckCircle2 className="h-4 w-4" />
            Confirmar chegada
          </button>
        </div>
        {aberto && <DadosComplementares consultation={consultation} modo="chegada" fechar={() => setAberto(null)} />}
      </>
    )
  }

  if (!consultation.arrival_time) return null

  const prio = ehPrioridade(consultation.priority)
  const chip = "h-7 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 border"
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <span className={cn(chip, "bg-teal-50 text-teal-700 border-teal-100")}>
          <Clock className="h-3.5 w-3.5" /> Chegou às {format(new Date(consultation.arrival_time), "HH:mm")}
        </span>
        <span className={cn(chip, "bg-slate-50 text-slate-600 border-slate-200")}>{consultation.tipo_consulta || "Primeira Consulta"}</span>
        <span className={cn(chip, prio ? "bg-orange-50 text-orange-700 border-orange-100" : "bg-slate-50 text-slate-500 border-slate-200")}>
          {prio && <Zap className="h-3.5 w-3.5" />}
          {prio ? consultation.priority : "Normal"}
        </span>
        {consultation.consultorio && (
          <span className={cn(chip, "bg-blue-50 text-blue-700 border-blue-100")}>
            <Megaphone className="h-3.5 w-3.5" /> Chamado no {consultation.consultorio}
          </span>
        )}
        <button onClick={() => setAberto("dados")} className={cn(chip, "border-transparent text-slate-500 hover:text-primary hover:bg-primary/10")}>
          <Pencil className="h-3.5 w-3.5" /> Dados complementares
        </button>
        {consultation.status === "Presente" && (
          <button onClick={desfazer} disabled={desfazendo} title="Desfazer chegada (confirmada por engano)" className={cn(chip, "border-transparent text-slate-400 hover:text-amber-700 hover:bg-amber-50")}>
            {desfazendo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />} Desfazer chegada
          </button>
        )}
      </div>
      {aberto && <DadosComplementares consultation={consultation} modo="dados" fechar={() => setAberto(null)} />}
    </>
  )
}

const RESIDENCIA = "RESIDÊNCIA"

// "28 anos, 5 meses e 13 dias" a partir de aaaa-mm-dd; null se a data não for válida
function idadeExtenso(iso: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null
  const nasc = parseISO(iso)
  const hoje = new Date()
  if (!isValid(nasc) || nasc > hoje || nasc.getFullYear() < 1900) return null
  const { years = 0, months = 0, days = 0 } = intervalToDuration({ start: nasc, end: hoje })
  const partes = [
    years > 0 && `${years} ${years === 1 ? "ano" : "anos"}`,
    months > 0 && `${months} ${months === 1 ? "mês" : "meses"}`,
    days > 0 && `${days} ${days === 1 ? "dia" : "dias"}`,
  ].filter(Boolean) as string[]
  if (partes.length === 0) return "Nasceu hoje"
  return partes.length === 1 ? partes[0] : `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}`
}

function DadosComplementares({
  consultation, modo, fechar,
}: {
  consultation: Consultation
  modo: "chegada" | "dados"
  fechar: () => void
}) {
  const { doctors, procedencias, updateConsultation, confirmarChegadaConsulta } = useAuth()
  const [tipo, setTipo] = useState(consultation.tipo_consulta || "Primeira Consulta")
  const [prioridade, setPrioridade] = useState(consultation.priority || SEM_PRIORIDADE)
  const [sisreg, setSisreg] = useState(consultation.sisreg || "")
  const [nasc, setNasc] = useState((consultation.birth_date || "").slice(0, 10))
  const [procedencia, setProcedencia] = useState(consultation.procedencia || "")
  const [municipio, setMunicipio] = useState(consultation.municipio || "")
  const [uf, setUf] = useState("MA")
  const [municipios, setMunicipios] = useState<string[]>([])
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [enviado, setEnviado] = useState(false)

  const medico = doctors.find(d => String(d.id) === String(consultation.doctor_id))?.name

  // O município escolhido pertence ao estado anterior: limpa ao trocar o UF
  const mudarUf = (novo: string) => { setUf(novo); setMunicipio("") }

  // Municípios do estado escolhido (padrão MA, como na internação)
  useEffect(() => {
    let vivo = true
    setCarregando(true)
    carregarMunicipios(uf).then(l => { if (vivo) { setMunicipios(l); setCarregando(false) } })
    return () => { vivo = false }
  }, [uf])


  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape" && !salvando) fechar() }
    window.addEventListener("keydown", tecla)
    return () => window.removeEventListener("keydown", tecla)
  }, [salvando, fechar])

  const opcoesProcedencia = useMemo(() => {
    const nomes = procedencias.map(p => p.name.toUpperCase()).filter(n => n !== RESIDENCIA && n !== "RESIDENCIA")
    return [RESIDENCIA, ...[...new Set(nomes)].sort((a, b) => a.localeCompare(b))]
  }, [procedencias])

  const enviar = async () => {
    setSalvando(true)
    try {
      await updateConsultation({ ...consultation, sisreg, birth_date: nasc || undefined, procedencia, municipio })
      if (modo === "chegada") {
        const r = await confirmarChegadaConsulta(consultation.id, { tipo_consulta: tipo, priority: prioridade })
        if (!r.success) { avisar(r.message, "erro"); return }
        setEnviado(true)
      } else {
        avisar("Dados complementares salvos.", "sucesso")
        fechar()
      }
    } catch {
      avisar("Não foi possível salvar. Verifique a conexão e tente de novo.", "erro")
    } finally {
      setSalvando(false)
    }
  }

  const base = "h-12 rounded-xl !bg-white border border-slate-300 shadow-sm text-slate-900 placeholder:text-slate-400 focus-visible:border-teal-500 focus-visible:ring-4 focus-visible:ring-teal-500/15"

  return createPortal(
    <div className="fixed inset-0 z-[150] grid place-items-center p-4">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-[3px] animate-in fade-in duration-200" onClick={() => !salvando && fechar()} />
      <div role="dialog" aria-modal="true" className="relative w-full max-w-3xl max-h-[calc(100vh-2rem)] overflow-y-auto rounded-3xl bg-white shadow-[0_24px_80px_-12px_rgba(15,23,42,0.45)] animate-in fade-in zoom-in-95 slide-in-from-bottom-2 duration-200">
        {enviado ? (
          <div className="p-8 text-center space-y-5">
            <div className="relative mx-auto h-20 w-20">
              <span className="absolute inset-0 rounded-full bg-teal-400/30 animate-ping [animation-iteration-count:2]" />
              <span className="relative grid place-items-center h-20 w-20 rounded-full bg-teal-500 text-white shadow-lg animate-in zoom-in-50 duration-500">
                <Send className="h-9 w-9" />
              </span>
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900">Enviado para a fila de espera</h2>
              <p className="text-sm text-slate-500 mt-1 uppercase font-semibold">{consultation.patient_name}</p>
            </div>
            <div className="rounded-2xl bg-teal-50 border border-teal-100 p-5 text-left flex gap-4">
              <div className="h-11 w-11 shrink-0 rounded-xl bg-white text-teal-600 grid place-items-center shadow-sm"><Tv className="h-5 w-5" /></div>
              <div>
                <p className="text-sm font-bold text-teal-900">Oriente o paciente</p>
                <p className="text-sm text-teal-800 mt-0.5 leading-relaxed">
                  Peça para aguardar na recepção: {medico ? <>o(a) médico(a) <strong>{medico}</strong></> : "o(a) médico(a)"} irá chamar pelo painel.
                </p>
              </div>
            </div>
            <button autoFocus onClick={fechar} className="w-full h-12 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold transition-all active:scale-[0.98]">
              Concluir
            </button>
          </div>
        ) : (
          <>
            <header className="sticky top-0 z-10 flex items-start gap-4 px-6 py-5 bg-gradient-to-r from-teal-600 to-emerald-600 border-b border-teal-700/20">
              <div className="h-11 w-11 shrink-0 rounded-2xl bg-white/20 ring-1 ring-white/30 text-white grid place-items-center"><UserCheck className="h-5 w-5" /></div>
              <div className="flex-1 min-w-0">
                <h2 className="text-lg font-bold text-white">{modo === "chegada" ? "Dados complementares" : "Editar dados complementares"}</h2>
                <p className="text-sm text-teal-50 truncate"><span className="font-semibold uppercase text-white">{consultation.patient_name}</span>{medico && <> · {medico}</>}</p>
              </div>
              <button onClick={fechar} disabled={salvando} aria-label="Fechar" className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/15"><X className="h-5 w-5" /></button>
            </header>

            <div className="p-6 md:p-8 space-y-5 bg-slate-50">
              {modo === "chegada" && (
                <section className="space-y-4 rounded-2xl bg-white border border-slate-200 shadow-sm p-5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-teal-700">Atendimento</h3>
                  <div className="space-y-2">
                    <Label className="text-[13px] font-semibold text-slate-800 ml-0.5">Tipo de consulta</Label>
                    {/* Fixo: define em qual quadro (Consulta ou Retorno) e em quais vagas o paciente conta */}
                    <div className="h-12 px-4 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-between text-sm font-semibold text-slate-700">
                      {tipo}
                      <span className="text-xs font-medium text-slate-400">definido no agendamento</span>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-[13px] font-semibold text-slate-800 ml-0.5">Prioridade</Label>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2" role="radiogroup" aria-label="Prioridade">
                      {OPCOES_PRIORIDADE.map(o => {
                        const ativo = prioridade === o.value
                        const prio = o.value !== SEM_PRIORIDADE
                        return (
                          <button key={o.value} role="radio" aria-checked={ativo} onClick={() => setPrioridade(o.value)}
                            className={cn("h-12 rounded-xl text-sm font-semibold border inline-flex items-center justify-center gap-1.5 transition-all",
                              ativo ? (prio ? "bg-orange-500 border-orange-500 text-white shadow-sm" : "bg-slate-800 border-slate-800 text-white shadow-sm") : "bg-white border-slate-300 text-slate-700 hover:border-slate-400 hover:bg-slate-50")}>
                            {prio && <Zap className="h-3.5 w-3.5" />}{o.label}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </section>
              )}

              <section className="space-y-4 rounded-2xl bg-white border border-slate-200 shadow-sm p-5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-teal-700">Dados complementares</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5 gap-y-4">
                  <div className="space-y-1.5">
                    <Label className="text-[13px] font-semibold text-slate-800 ml-0.5">SISREG</Label>
                    <Input className={base} placeholder="Nº da solicitação" value={sisreg} onChange={e => setSisreg(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[13px] font-semibold text-slate-800 ml-0.5">Data de nascimento</Label>
                    <Input type="date" className={base} value={nasc} max={new Date().toISOString().slice(0, 10)} onChange={e => setNasc(e.target.value)} />
                    {idadeExtenso(nasc) && (
                      <p className="ml-0.5 text-sm font-semibold text-teal-700 animate-in fade-in duration-200">{idadeExtenso(nasc)}</p>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[13px] font-semibold text-slate-800 ml-0.5">Procedência</Label>
                    <ListaBusca valor={procedencia} opcoes={opcoesProcedencia} onChange={setProcedencia} placeholder="Selecione a unidade" buscaPlaceholder="Buscar unidade..." vazio="Nenhuma unidade encontrada." className="!h-12 !bg-white !border-slate-300 !shadow-sm !text-slate-900 hover:!border-slate-400" largura={380} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[13px] font-semibold text-slate-800 ml-0.5">UF e município</Label>
                    <div className="flex gap-2">
                      <Select value={uf} onValueChange={mudarUf}>
                        <SelectTrigger className="!h-12 w-[5.5rem] shrink-0 rounded-xl !bg-white border border-slate-300 shadow-sm font-bold text-slate-900" title="Estado (UF)"><SelectValue /></SelectTrigger>
                        <SelectContent className="z-[300] max-h-72 min-w-[5rem]">
                          {estados.map(e => <SelectItem key={e.sigla} value={e.sigla}>{e.sigla}</SelectItem>)}
                        </SelectContent>
                      </Select>
                      <div className="flex-1 min-w-0">
                    <ListaBusca valor={municipio} opcoes={municipios} onChange={setMunicipio} placeholder="Buscar município" buscaPlaceholder="Digite o nome..." vazio="Nenhum município encontrado." carregando={carregando} className="!h-12 !bg-white !border-slate-300 !shadow-sm !text-slate-900 hover:!border-slate-400" largura={380} />
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            </div>

            <footer className="sticky bottom-0 flex flex-col-reverse sm:flex-row sm:justify-end gap-2 px-6 py-4 bg-white border-t border-slate-200 shadow-[0_-8px_24px_-12px_rgba(15,23,42,0.15)]">
              <button onClick={fechar} disabled={salvando} className="h-12 px-5 rounded-xl text-sm font-semibold text-slate-700 border border-slate-300 bg-white hover:bg-slate-50">Cancelar</button>
              <button onClick={enviar} disabled={salvando} className="h-12 px-6 rounded-xl text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 inline-flex items-center justify-center gap-2 shadow-sm shadow-teal-600/25 transition-all active:scale-[0.98] disabled:opacity-60">
                {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                {modo === "chegada" ? (salvando ? "Enviando" : "Enviar para fila de espera") : (salvando ? "Salvando" : "Salvar dados")}
              </button>
            </footer>
          </>
        )}
      </div>
    </div>,
    document.body,
  )
}
