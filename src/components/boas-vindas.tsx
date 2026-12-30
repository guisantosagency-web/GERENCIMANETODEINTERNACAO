"use client"

import { useEffect, useState } from "react"
import { FundoGrafico } from "@/components/fundo-grafico"

type Props = {
  nome: string
  detalhe?: string
  selo?: string
  mensagem: React.ReactNode
  rodape: string
  duracaoMs?: number
  onFechar: () => void
}

function saudacao(d: Date) {
  const h = d.getHours()
  return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite"
}

// Tela cheia de recepção (login e escolha do médico), com o mesmo fundo gráfico do login
export function BoasVindas({ nome, detalhe, selo, mensagem, rodape, duracaoMs = 3600, onFechar }: Props) {
  const [agora, setAgora] = useState<Date | null>(null)
  useEffect(() => setAgora(new Date()), [])
  const atraso = (ms: number) => ({ animationDelay: `${ms}ms`, animationFillMode: "backwards" as const })
  const data = agora ? agora.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" }) : ""

  return (
    <div onClick={onFechar} className="fixed inset-0 z-[400] overflow-y-auto bg-[#f4f5f7] text-slate-900 cursor-pointer animate-in fade-in duration-500 flex p-4">
      <FundoGrafico />

      <div className="relative m-auto w-full max-w-2xl rounded-3xl bg-white px-6 py-10 sm:px-12 text-center shadow-2xl shadow-black/15 animate-in zoom-in-95 duration-500">
        <img src="/images/hto-20nova.png" alt="HTO Caxias" className="mx-auto h-32 w-auto object-contain animate-in zoom-in-50 duration-700" style={atraso(100)} />

        {selo && <span className="inline-block mt-6 px-4 py-1 rounded-full bg-[#1d4ed8] text-white text-[11px] font-bold tracking-[0.2em] animate-in fade-in slide-in-from-bottom-2 duration-500" style={atraso(500)}>{selo}</span>}
        <p className={`${selo ? "mt-4" : "mt-8"} text-sm font-semibold uppercase tracking-[0.2em] text-[#1d4ed8] animate-in fade-in slide-in-from-bottom-3 duration-700`} style={atraso(400)}>
          {agora ? saudacao(agora) : "Olá"} · seja bem-vindo(a)
        </p>
        <h1 className="mt-3 text-3xl md:text-5xl font-bold uppercase leading-tight tracking-tight animate-in fade-in slide-in-from-bottom-4 duration-700" style={atraso(600)}>{nome}</h1>
        {detalhe && <p className="mt-3 text-sm font-semibold uppercase tracking-[0.18em] text-slate-500 animate-in fade-in duration-700" style={atraso(800)}>{detalhe}</p>}

        <p className="mt-6 mx-auto max-w-xl text-base md:text-lg leading-relaxed text-slate-600 animate-in fade-in slide-in-from-bottom-3 duration-700" style={atraso(1000)}>{mensagem}</p>

        {data && <p className="mt-6 text-xs font-medium capitalize text-slate-400 animate-in fade-in duration-700" style={atraso(1200)}>{data}</p>}
        <div className="mt-5 mx-auto h-1 w-60 rounded-full bg-slate-200 overflow-hidden">
          <div className="h-full rounded-full bg-[#1d4ed8]" style={{ animation: `bv-barra ${duracaoMs}ms linear forwards` }} />
        </div>
        <p className="mt-3 text-xs text-slate-400">{rodape}</p>
      </div>
      <style>{"@keyframes bv-barra{from{width:0}to{width:100%}}"}</style>
    </div>
  )
}
