"use client"

import { useEffect, useState } from "react"
import { BedDouble, CalendarClock, ClipboardCheck, FileText, FlaskConical, Stethoscope, Accessibility, User, ArrowLeft, Check, Loader2 } from "lucide-react"
import { FundoGrafico } from "@/components/fundo-grafico"
import { SERVICOS, clienteSenhas, type Senha, type ServicoId } from "@/lib/senhas"

const ICONES: Record<ServicoId, typeof User> = {
  consulta: Stethoscope, retorno: CalendarClock, exame: FlaskConical,
  triagem: ClipboardCheck, internacao: BedDouble, laudo: FileText,
}

const BOTAO = "rounded-[3vh] bg-white text-[#0B1F4D] shadow-2xl shadow-primary/20 ring-2 ring-primary/20 font-black font-space transition active:scale-95 hover:ring-primary focus-visible:outline-none focus-visible:ring-8 focus-visible:ring-primary disabled:opacity-60"

/** Página pública (totem/tablet) para o paciente retirar a senha. */
export default function RetirarSenhaPage() {
  const [prioridade, setPrioridade] = useState<boolean | null>(null)
  const [senha, setSenha] = useState<Senha | null>(null)
  const [gerando, setGerando] = useState<ServicoId | null>(null)
  const [erro, setErro] = useState("")

  const inicio = () => { setPrioridade(null); setSenha(null); setErro("") }

  // Quem desiste no meio não deixa a tela presa na escolha
  useEffect(() => {
    if (prioridade === null || senha || gerando) return
    const t = setTimeout(inicio, 40000)
    return () => clearTimeout(t)
  }, [prioridade, senha, gerando])

  const gerar = async (servico: ServicoId) => {
    if (gerando || prioridade === null) return
    setGerando(servico)
    setErro("")
    try {
      const { data, error } = await clienteSenhas().rpc("gerar_senha", { p_servico: servico, p_prioridade: prioridade })
      const nova = (data as Senha[] | null)?.[0]
      if (error || !nova) setErro("Não foi possível gerar a senha. Procure a recepção.")
      else setSenha(nova)
    } catch {
      setErro("Sem conexão. Procure a recepção.")
    } finally {
      setGerando(null)
    }
  }

  const servico = senha && SERVICOS.find((s) => s.id === senha.servico)

  return (
    <main className="fixed inset-0 overflow-hidden bg-white text-[#0B1F4D]">
      <FundoGrafico />
      <div className="relative flex h-full flex-col items-center gap-[3vh] overflow-y-auto p-[3vh] text-center">
        <img src="/images/hto-20nova.png" alt="Hospital de Traumatologia e Ortopedia — Caxias" className="h-[12vh] w-auto shrink-0 object-contain" />

        {senha && servico ? (
          <section aria-live="polite" className="flex w-full max-w-6xl flex-1 flex-col items-center justify-center gap-[3vh]">
            <p className="font-bold text-slate-600 text-[4vh]">{servico.nome}{senha.prioridade ? " · Prioridade" : ""}</p>
            <p className="font-black font-space leading-none tracking-tight whitespace-nowrap text-primary text-[min(15vw,22vh)]">{senha.codigo}</p>
            <p className="font-semibold text-balance text-[3.5vh]">Aguarde ser chamado no painel para o {servico.guiche}.</p>
            <p className="font-black font-space text-[5vh]">Já anotou sua senha?</p>
            <button type="button" onClick={inicio} className="flex items-center gap-4 rounded-full bg-primary px-[8vw] py-[3vh] font-black font-space text-white shadow-2xl shadow-primary/40 text-[5vh] active:scale-95 focus-visible:outline-none focus-visible:ring-8 focus-visible:ring-blue-300">
              <Check aria-hidden className="h-[5vh] w-[5vh]" /> Sim, anotei
            </button>
          </section>
        ) : prioridade === null ? (
          <section className="flex w-full max-w-6xl flex-1 flex-col justify-center gap-[5vh]">
            <h1 className="font-black font-space text-balance text-[6vh]">Retire sua senha</h1>
            <div className="grid h-[48vh] grid-cols-2 gap-[3vw] portrait:grid-cols-1">
              <button type="button" onClick={() => setPrioridade(false)} className={`${BOTAO} flex flex-col items-center justify-center gap-[2vh] text-[6vh]`}>
                <User aria-hidden className="h-[12vh] w-[12vh] text-primary" /> NORMAL
              </button>
              <button type="button" onClick={() => setPrioridade(true)} className={`${BOTAO} flex flex-col items-center justify-center gap-[2vh] text-[6vh]`}>
                <Accessibility aria-hidden className="h-[12vh] w-[12vh] text-primary" /> PRIORIDADE
                <span className="px-6 font-sans font-semibold text-slate-600 text-[2.4vh]">60 anos ou mais, gestante, lactante, com criança de colo, pessoa com deficiência ou autismo, mobilidade reduzida</span>
              </button>
            </div>
          </section>
        ) : (
          <section className="flex w-full max-w-7xl flex-1 flex-col justify-center gap-[3vh]">
            <h1 className="font-black font-space text-[5vh]">Qual é o seu atendimento?{prioridade ? " (Prioridade)" : ""}</h1>
            <div className="grid grid-cols-3 gap-[2vw] portrait:grid-cols-2">
              {SERVICOS.map((s) => {
                const Icone = gerando === s.id ? Loader2 : ICONES[s.id]
                return (
                  <button key={s.id} type="button" disabled={!!gerando} onClick={() => gerar(s.id)} className={`${BOTAO} flex h-[24vh] flex-col items-center justify-center gap-[2vh] px-4 uppercase leading-tight text-[min(3vw,4vh)] portrait:text-[3vh]`}>
                    <Icone aria-hidden className={`h-[8vh] w-[8vh] text-primary ${gerando === s.id ? "animate-spin" : ""}`} />
                    {s.nome}
                  </button>
                )
              })}
            </div>
            {erro && <p role="alert" className="font-bold text-red-700 text-[3vh]">{erro}</p>}
            <button type="button" onClick={inicio} disabled={!!gerando} className="mx-auto flex items-center gap-3 rounded-full border-2 border-primary bg-white px-10 py-[1.5vh] font-bold text-primary text-[3vh]">
              <ArrowLeft aria-hidden /> Voltar
            </button>
          </section>
        )}
      </div>
    </main>
  )
}
