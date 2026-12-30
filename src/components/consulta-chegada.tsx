"use client"

import { useEffect, useMemo, useState } from "react"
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
import { avisar, confirmar } from "@/lib/feedback"
import { cn } from "@/lib/utils"
import { Etapas, ICONES, Selo } from "@/components/pagina"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"

// Chegada do paciente na recepção de consultas.
// "Confirmar chegada" abre a tela de dados complementares; ao enviar, o paciente entra
// na fila de espera do médico e a recepção vê o aviso para orientá-lo.
export function ChegadaConsulta({ consultation, compacto }: { consultation: Consultation; compacto?: boolean }) {
  const { confirmarChegadaConsulta } = useAuth()
  const [aberto, setAberto] = useState<"chegada" | "dados" | null>(null)
  const [desfazendo, setDesfazendo] = useState(false)

  const desfazer = async () => {
    if (desfazendo) return
    if (!(await confirmar({ titulo: "Desfazer chegada", mensagem: `Desfazer a chegada de ${consultation.patient_name}? O paciente sai da fila de espera.`, confirmarTexto: "Desfazer chegada", perigo: true }))) return
    setDesfazendo(true)
    try {
      const r = await confirmarChegadaConsulta(consultation.id, null)
      avisar(r.success ? "Chegada desfeita." : r.message, r.success ? "info" : "erro")
    } catch {
      avisar("Não foi possível desfazer a chegada. Verifique a conexão.", "erro")
    } finally {
      setDesfazendo(false)
    }
  }

  if (consultation.status === "Agendado") {
    return (
      <>
        <div className={cn("flex flex-wrap items-center gap-3", !compacto && "p-3 rounded-2xl bg-muted")}>
          {!compacto && <Selo icon={ICONES.chegada} />}
          <div className={cn("flex-1 min-w-40", compacto && "hidden")}>
            <p className="text-sm font-semibold text-foreground">Aguardando chegada</p>
            <p className="text-xs text-muted-foreground">O paciente chegou à recepção?</p>
          </div>
          <button
            onClick={() => setAberto("chegada")}
            className="w-full sm:w-auto h-10 whitespace-nowrap px-5 bg-primary hover:bg-brand-strong text-primary-foreground rounded-full text-sm font-semibold flex items-center justify-center gap-2 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <CheckCircle2 className="h-4 w-4" />
            Confirmar chegada
          </button>
        </div>
        {aberto && <DadosComplementares consultation={consultation} modo="chegada" fechar={() => setAberto(null)} />}
      </>
    )
  }

  if (!consultation.arrival_time) return compacto ? <span className="text-muted-foreground">-</span> : null

  const prio = ehPrioridade(consultation.priority)
  const chip = "h-7 px-2.5 rounded-full text-xs font-medium inline-flex items-center gap-1.5 border"
  return (
    <>
      <div className={cn("flex flex-wrap items-center gap-2", !compacto && "border-t pt-3")}>
        <span className={cn(chip, "bg-muted text-secondary-foreground")}>
          <Clock className="h-3.5 w-3.5" /> Chegou às {format(new Date(consultation.arrival_time), "HH:mm")}
        </span>
        <span className={cn(chip, "bg-card text-secondary-foreground")}>{consultation.tipo_consulta || "Primeira Consulta"}</span>
        <span className={cn(chip, prio ? "bg-amber-50 text-amber-800 border-amber-200" : "bg-card text-muted-foreground")}>
          {prio && <Zap className="h-3.5 w-3.5" />}
          {prio ? consultation.priority : "Normal"}
        </span>
        {consultation.consultorio && (
          <span className={cn(chip, "bg-sky-50 text-sky-800 border-sky-200")}>
            <Megaphone className="h-3.5 w-3.5" /> Chamado no {consultation.consultorio}
          </span>
        )}
        <button onClick={() => setAberto("dados")} className={cn(chip, !compacto && "sm:ml-auto", "border-input text-secondary-foreground hover:bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2")}>
          <Pencil className="h-3.5 w-3.5" /> Dados complementares
        </button>
        {consultation.status === "Presente" && (
          <button onClick={desfazer} disabled={desfazendo} title="Desfazer chegada (confirmada por engano)" className={cn(chip, "border-transparent text-muted-foreground hover:text-amber-800 hover:bg-amber-50 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2")}>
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


  // Elemento que abriu o modal, para devolver o foco ao fechar
  const [origem] = useState(() => (typeof document === "undefined" ? null : (document.activeElement as HTMLElement | null)))

  const alterado = !enviado && (
    sisreg !== (consultation.sisreg || "") ||
    nasc !== (consultation.birth_date || "").slice(0, 10) ||
    procedencia !== (consultation.procedencia || "") ||
    municipio !== (consultation.municipio || "") ||
    prioridade !== (consultation.priority || SEM_PRIORIDADE)
  )

  const tentarFechar = async () => {
    if (salvando) return
    if (alterado && !(await confirmar({ titulo: "Sair sem salvar?", mensagem: "Os dados preenchidos serão descartados.", confirmarTexto: "Descartar", perigo: true }))) return
    fechar()
  }

  const opcoesProcedencia = useMemo(() => {
    const nomes = procedencias.map(p => p.name.toUpperCase()).filter(n => n !== RESIDENCIA && n !== "RESIDENCIA")
    return [RESIDENCIA, ...[...new Set(nomes)].sort((a, b) => a.localeCompare(b))]
  }, [procedencias])

  const enviar = async () => {
    if (salvando) return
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

  const base = "h-10 rounded-lg !bg-card border border-input text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"

  return (
    <Dialog open onOpenChange={aberto => { if (!aberto) tentarFechar() }}>
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        onCloseAutoFocus={e => { e.preventDefault(); if (origem?.isConnected) origem.focus() }}
        className="block w-[calc(100%-2rem)] sm:max-w-5xl max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-3xl bg-card p-0"
      >
        {enviado ? (
          <div className="p-6 text-center space-y-4">
            <Etapas atual={1} itens={[{ rotulo: "Dados do paciente", icon: ICONES.formulario }, { rotulo: "Fila de espera", icon: ICONES.fila }]} />
            <span className="mx-auto grid place-items-center h-12 w-12 rounded-full bg-emerald-50 text-emerald-700">
              <Send aria-hidden className="h-6 w-6" />
            </span>
            <div>
              <DialogTitle className="text-base font-semibold text-foreground">Enviado para a fila de espera</DialogTitle>
              <p className="text-sm text-muted-foreground mt-1 font-semibold">{consultation.patient_name}</p>
            </div>
            <div className="rounded-lg bg-muted border p-4 text-left flex gap-3">
              <div className="shrink-0 text-muted-foreground"><Tv className="h-5 w-5" /></div>
              <div>
                <p className="text-sm font-semibold text-foreground">Oriente o paciente</p>
                <p className="text-sm text-secondary-foreground mt-0.5 leading-relaxed">
                  Peça para aguardar na recepção: {medico ? <>o(a) médico(a) <strong>{medico}</strong></> : "o(a) médico(a)"} irá chamar pelo painel.
                </p>
              </div>
            </div>
            <button autoFocus onClick={fechar} className="w-full h-10 rounded-lg bg-primary hover:bg-brand-strong text-primary-foreground text-sm font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
              Concluir
            </button>
          </div>
        ) : (
          <>
            <header className="sticky top-0 z-10 flex items-start gap-3 px-4 sm:px-5 py-4 bg-card border-b">
              <Selo icon={ICONES.chegada} />
              <div className="flex-1 min-w-0">
                <DialogTitle className="text-base font-semibold text-foreground">{modo === "chegada" ? "Dados complementares" : "Editar dados complementares"}</DialogTitle>
                <p className="text-sm text-muted-foreground truncate"><span className="font-semibold text-foreground">{consultation.patient_name}</span>{medico && <> · {medico}</>}</p>
              </div>
              <button onClick={tentarFechar} disabled={salvando} aria-label="Fechar" className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"><X className="h-5 w-5" /></button>
            </header>

            <div className="p-4 sm:p-5 space-y-4 bg-background">
              {modo === "chegada" && (
                <Etapas atual={0} itens={[{ rotulo: "Dados do paciente", icon: ICONES.formulario }, { rotulo: "Fila de espera", icon: ICONES.fila }]} />
              )}
              <div className={cn("grid gap-4 items-start", modo === "chegada" && "lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]")}>
              {modo === "chegada" && (
                <div className="min-w-0 space-y-4">
                <div className="rounded-3xl bg-primary p-5 text-primary-foreground">
                  <p className="text-xs text-white/85">Paciente</p>
                  <p className="text-2xl font-semibold leading-tight break-words">{consultation.patient_name}</p>
                  {medico && <p className="mt-2 text-sm text-white/85">{medico}</p>}
                </div>
                <section className="space-y-4 rounded-3xl bg-card border border-border/60 p-4">
                  <h3 className="text-base font-semibold text-foreground">Atendimento</h3>
                  <div className="space-y-2">
                    <Label className="text-sm font-medium">Tipo de consulta</Label>
                    {/* Fixo: define em qual quadro (Consulta ou Retorno) e em quais vagas o paciente conta */}
                    <div className="min-h-10 px-3 py-2 rounded-lg bg-muted border flex flex-wrap items-center justify-between gap-x-2 text-sm font-semibold text-secondary-foreground">
                      {tipo}
                      <span className="text-xs font-medium text-muted-foreground">definido no agendamento</span>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-sm font-medium">Prioridade</Label>
                    <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Prioridade">
                      {OPCOES_PRIORIDADE.map(o => {
                        const ativo = prioridade === o.value
                        const prio = o.value !== SEM_PRIORIDADE
                        return (
                          <button key={o.value} role="radio" aria-checked={ativo} onClick={() => setPrioridade(o.value)}
                            className={cn("h-10 rounded-full text-sm font-semibold border inline-flex items-center justify-center gap-1.5 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                              ativo ? (prio ? "bg-amber-100 border-amber-600 text-amber-900" : "bg-brand-soft border-primary text-brand-strong") : "bg-card border-input text-secondary-foreground hover:bg-muted")}>
                            {ativo ? <CheckCircle2 aria-hidden className="h-3.5 w-3.5" /> : prio && <Zap className="h-3.5 w-3.5" />}{o.label}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </section>
                </div>
              )}

              <section className="space-y-4 rounded-3xl bg-card border border-border/60 p-4">
                <h3 className="text-base font-semibold text-foreground">Dados complementares</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5 gap-y-4">
                  <div className="space-y-1.5">
                    <Label className="text-sm font-medium">SISREG</Label>
                    <Input className={base} placeholder="Nº da solicitação" value={sisreg} onChange={e => setSisreg(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-sm font-medium">Data de nascimento</Label>
                    <Input type="date" className={base} value={nasc} max={new Date().toISOString().slice(0, 10)} onChange={e => setNasc(e.target.value)} />
                    {idadeExtenso(nasc) && (
                      <p className="text-sm font-medium text-secondary-foreground animate-in fade-in duration-200">{idadeExtenso(nasc)}</p>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-sm font-medium">Procedência</Label>
                    <ListaBusca valor={procedencia} opcoes={opcoesProcedencia} onChange={setProcedencia} placeholder="Selecione a unidade" buscaPlaceholder="Buscar unidade..." vazio="Nenhuma unidade encontrada." className="!h-10 !bg-card !border-input !text-foreground" largura={380} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-sm font-medium">UF e município</Label>
                    <div className="flex gap-2">
                      <Select value={uf} onValueChange={mudarUf}>
                        <SelectTrigger className="!h-10 w-[5.5rem] shrink-0 rounded-lg !bg-card border border-input font-semibold text-foreground" title="Estado (UF)"><SelectValue /></SelectTrigger>
                        <SelectContent className="z-[300] max-h-72 min-w-[5rem]">
                          {estados.map(e => <SelectItem key={e.sigla} value={e.sigla}>{e.sigla}</SelectItem>)}
                        </SelectContent>
                      </Select>
                      <div className="flex-1 min-w-0">
                    <ListaBusca valor={municipio} opcoes={municipios} onChange={setMunicipio} placeholder="Buscar município" buscaPlaceholder="Digite o nome..." vazio="Nenhum município encontrado." carregando={carregando} className="!h-10 !bg-card !border-input !text-foreground" largura={380} />
                      </div>
                    </div>
                  </div>
                </div>
              </section>
              </div>
            </div>

            <footer className="sticky bottom-0 flex flex-col-reverse sm:flex-row sm:justify-end gap-2 px-4 sm:px-5 py-3 bg-card border-t">
              <button onClick={tentarFechar} disabled={salvando} className="h-10 px-4 rounded-lg text-sm font-medium border border-input bg-card text-foreground hover:bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">Cancelar</button>
              <button onClick={enviar} disabled={salvando} className="h-10 px-5 rounded-lg text-sm font-semibold text-primary-foreground bg-primary hover:bg-brand-strong inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
                {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                {modo === "chegada" ? (salvando ? "Enviando" : "Enviar para fila de espera") : (salvando ? "Salvando" : "Salvar dados")}
              </button>
            </footer>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
