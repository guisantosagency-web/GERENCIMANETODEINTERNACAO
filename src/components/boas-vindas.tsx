"use client"

import { useEffect, useState } from "react"

type Props = {
  nome: string
  detalhe?: string
  selo?: string
  mensagem: React.ReactNode
  rodape: string
  duracaoMs?: number
  onFechar: () => void
}

const ORBITAS = [
  { inset: "-6%", n: 8, dur: 26, horario: true, tam: 20, op: 1 },
  { inset: "-22%", n: 10, dur: 36, horario: false, tam: 16, op: 0.8 },
  { inset: "-38%", n: 12, dur: 48, horario: true, tam: 13, op: 0.55 },
]

function saudacao(d: Date) {
  const h = d.getHours()
  return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite"
}

// Tela cheia de recepção (login e escolha do médico) na paleta da logo do HTO
export function BoasVindas({ nome, detalhe, selo, mensagem, rodape, duracaoMs = 3600, onFechar }: Props) {
  const [agora, setAgora] = useState<Date | null>(null)
  useEffect(() => setAgora(new Date()), [])
  const atraso = (ms: number) => ({ animationDelay: `${ms}ms`, animationFillMode: "backwards" as const })
  const data = agora ? agora.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" }) : ""

  return (
    <div onClick={onFechar} className="fixed inset-0 z-[400] overflow-hidden bg-[#0b0b0d] text-white cursor-pointer animate-in fade-in duration-500 grid place-items-center">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_32%,rgba(227,6,19,0.34),transparent_52%),radial-gradient(circle_at_50%_110%,rgba(227,6,19,0.18),transparent_50%)]" />
      <div className="absolute inset-0 opacity-[0.06]" style={{ backgroundImage: "radial-gradient(#fff 1px, transparent 1px)", backgroundSize: "26px 26px" }} />

      <div className="relative w-full max-w-3xl px-6 text-center">
        {/* logo + cruzes orbitando */}
        <div className="relative mx-auto h-48 w-48 sm:h-56 sm:w-56 animate-in zoom-in-50 duration-700" style={atraso(100)}>
          <div className="absolute -inset-3 rounded-full bg-[#e30613]/20 blur-2xl bv-pulso" />
          {ORBITAS.map((o, oi) => (
            <div key={oi} className={o.horario ? "bv-cw" : "bv-ccw"} style={{ position: "absolute", inset: o.inset, animationDuration: `${o.dur}s`, borderRadius: "9999px", border: "1px solid rgba(255,255,255,0.07)" }}>
              {Array.from({ length: o.n }).map((_, i) => {
                const ang = (i / o.n) * 2 * Math.PI
                return (
                  <div key={i} className={o.horario ? "bv-cw-inv" : "bv-ccw-inv"}
                    style={{ position: "absolute", left: `${50 + 50 * Math.sin(ang)}%`, top: `${50 - 50 * Math.cos(ang)}%`, animationDuration: `${o.dur}s`, opacity: o.op }}>
                    <svg viewBox="0 0 24 24" style={{ width: o.tam, height: o.tam, filter: "drop-shadow(0 0 6px rgba(227,6,19,0.85))" }}><path d="M9 2h6v7h7v6h-7v7H9v-7H2V9h7z" fill="#e30613" /></svg>
                  </div>
                )
              })}
            </div>
          ))}
          <div className="absolute inset-0 rounded-full bg-white grid place-items-center shadow-[0_25px_70px_-15px_rgba(227,6,19,0.65)] ring-8 ring-white/10">
            <img src="/images/hto-20nova.png" alt="HTO Caxias" className="h-[60%] w-auto object-contain" />
          </div>
        </div>

        {selo && <span className="inline-block mt-14 px-4 py-1 rounded-full bg-[#e30613] text-white text-[11px] font-bold tracking-[0.2em] animate-in fade-in slide-in-from-bottom-2 duration-500" style={atraso(500)}>{selo}</span>}
        <p className={`${selo ? "mt-5" : "mt-14"} text-base font-semibold uppercase tracking-[0.25em] text-red-300 animate-in fade-in slide-in-from-bottom-3 duration-700`} style={atraso(400)}>
          {agora ? saudacao(agora) : "Olá"} · seja bem-vindo(a)
        </p>
        <h1 className="mt-3 text-4xl md:text-6xl font-bold uppercase leading-tight tracking-tight bg-gradient-to-b from-white to-white/70 bg-clip-text text-transparent animate-in fade-in slide-in-from-bottom-4 duration-700" style={atraso(600)}>{nome}</h1>
        {detalhe && <p className="mt-3 text-sm font-semibold uppercase tracking-[0.18em] text-white/60 animate-in fade-in duration-700" style={atraso(800)}>{detalhe}</p>}

        <div className="mt-9 mx-auto max-w-2xl rounded-2xl border border-white/10 bg-white/[0.05] backdrop-blur-md px-7 py-5 animate-in fade-in slide-in-from-bottom-3 duration-700" style={atraso(1000)}>
          <p className="text-lg md:text-xl leading-relaxed text-white/90">{mensagem}</p>
        </div>

        {data && <p className="mt-6 text-xs font-medium capitalize text-white/40 animate-in fade-in duration-700" style={atraso(1200)}>{data}</p>}
        <div className="mt-6 mx-auto h-1 w-60 rounded-full bg-white/15 overflow-hidden">
          <div className="h-full rounded-full bg-[#e30613]" style={{ animation: `bv-barra ${duracaoMs}ms linear forwards` }} />
        </div>
        <p className="mt-3 text-xs text-white/40">{rodape}</p>
      </div>
      <style>{"@keyframes bv-barra{from{width:0}to{width:100%}}@keyframes bv-g{to{transform:rotate(360deg)}}@keyframes bv-gi{to{transform:translate(-50%,-50%) rotate(-360deg)}}@keyframes bv-a{to{transform:rotate(-360deg)}}@keyframes bv-ai{to{transform:translate(-50%,-50%) rotate(360deg)}}@keyframes bv-p{0%,100%{opacity:.6;transform:scale(1)}50%{opacity:1;transform:scale(1.08)}}.bv-cw{animation:bv-g linear infinite}.bv-cw-inv{animation:bv-gi linear infinite;transform:translate(-50%,-50%)}.bv-ccw{animation:bv-a linear infinite}.bv-ccw-inv{animation:bv-ai linear infinite;transform:translate(-50%,-50%)}.bv-pulso{animation:bv-p 3s ease-in-out infinite}"}</style>
    </div>
  )
}
