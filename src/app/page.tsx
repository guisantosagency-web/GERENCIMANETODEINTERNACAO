"use client"

import type React from "react"
import { useState, useEffect, useRef } from "react"
import { useRouter } from "next/navigation"
import { useAuth, AuthProvider } from "@/lib/auth-context"
import { consultorioDoUsuario } from "@/lib/consultorio"
import { BoasVindas } from "@/components/boas-vindas"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Eye, EyeOff, AlertCircle, Loader2, ShieldCheck, ArrowRight, LockKeyhole, UserRound,
  BedDouble, Stethoscope, FlaskConical, BarChart3, CheckCircle2,
} from "lucide-react"

const ORBITAS = [
  { inset: "0%", n: 8, dur: 30, horario: true, tam: "clamp(12px, 1.5vw, 22px)", op: 1 },
  { inset: "8%", n: 6, dur: 38, horario: false, tam: "clamp(10px, 1.2vw, 18px)", op: 0.85 },
  { inset: "15%", n: 5, dur: 46, horario: true, tam: "clamp(8px, 1vw, 15px)", op: 0.7 },
]

function LoginForm() {
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [capsLock, setCapsLock] = useState(false)
  const [boasVindas, setBoasVindas] = useState<{ nome: string; destino: string } | null>(null)
  const loginManual = useRef(false)
  const { login, user, isLoading: authLoading } = useAuth()
  const router = useRouter()

  useEffect(() => {
    if (user && !authLoading && !loginManual.current) {
      router.push(consultorioDoUsuario(user.username) ? "/consultorio" : "/dashboard")
    }
  }, [user, authLoading, router])

  useEffect(() => {
    if (!boasVindas) return
    const t = setTimeout(() => router.push(boasVindas.destino), 3600)
    return () => clearTimeout(t)
  }, [boasVindas, router])

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-teal-50 to-slate-50">
        <div className="flex flex-col items-center gap-5">
          <div className="w-16 h-16 rounded-2xl bg-white border border-slate-200 shadow-lg flex items-center justify-center">
            <Loader2 className="h-8 w-8 text-teal-500 animate-spin" />
          </div>
          <p className="text-xs font-bold text-slate-500 uppercase tracking-widest animate-pulse">Verificando sessão...</p>
        </div>
      </div>
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    setIsLoading(true)
    loginManual.current = true
    const success = await login(username, password)
    if (success) {
      let nome = username
      try { const u = JSON.parse(localStorage.getItem("hto_user") || "null"); if (u?.name) nome = u.name } catch {}
      setBoasVindas({ nome, destino: consultorioDoUsuario(username) ? "/consultorio" : "/dashboard" })
    } else {
      loginManual.current = false
      setError("Usuário ou senha incorretos. Tente novamente.")
      setIsLoading(false)
    }
  }

  const modulos = [
    { icon: BedDouble, t: "Internações", d: "Admissão, leitos e acompanhamento" },
    { icon: Stethoscope, t: "Consultas e retornos", d: "Agenda, fila e chamada no painel" },
    { icon: FlaskConical, t: "Exames", d: "Agendamento, chegada, resultados e entrega" },
    { icon: BarChart3, t: "Indicadores", d: "Dashboards e relatórios da gestão" },
  ]

  return (
    <div className="min-h-screen flex bg-white">
      {boasVindas && (
        <BoasVindas nome={boasVindas.nome} onFechar={() => router.push(boasVindas.destino)} rodape="Abrindo o sistema… toque para continuar"
          mensagem={<>Desejamos a você um excelente trabalho.<br />Ficamos felizes em ter você somando para um atendimento de excelência no <b>HTO Caxias</b>.</>} />
      )}
      {/* PAINEL INSTITUCIONAL */}
      <div className="hidden lg:flex lg:w-[52%] relative overflow-hidden bg-[#0b0b0d] items-center justify-center">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,rgba(227,6,19,0.28),transparent_55%)]" />
        <div className="absolute inset-0 opacity-[0.06]" style={{ backgroundImage: "radial-gradient(#fff 1px, transparent 1px)", backgroundSize: "26px 26px" }} />

        <div className="relative grid place-items-center" style={{ width: "min(560px, 44vw)", height: "min(560px, 44vw)" }}>
          {/* anéis */}
          <div className="absolute inset-0 rounded-full border border-white/10" />
          <div className="absolute inset-10 rounded-full border border-dashed border-white/15" />
          {/* cruzes orbitando sem parar: umas no sentido horário, outras no anti-horário */}
          {ORBITAS.map((o, oi) => (
            <div key={oi} className={o.horario ? "hto-cw" : "hto-ccw"} style={{ position: "absolute", inset: o.inset, animationDuration: `${o.dur}s` }}>
              {Array.from({ length: o.n }).map((_, i) => {
                const ang = (i / o.n) * 2 * Math.PI
                return (
                  <div key={i} className={o.horario ? "hto-cw-inv" : "hto-ccw-inv"}
                    style={{ position: "absolute", left: `${50 + 50 * Math.sin(ang)}%`, top: `${50 - 50 * Math.cos(ang)}%`, animationDuration: `${o.dur}s`, opacity: o.op }}>
                    <svg viewBox="0 0 24 24" style={{ width: o.tam, height: o.tam, filter: "drop-shadow(0 0 6px rgba(227,6,19,0.85))" }}><path d="M9 2h6v7h7v6h-7v7H9v-7H2V9h7z" fill="#e30613" /></svg>
                  </div>
                )
              })}
            </div>
          ))}
          {/* logo */}
          <div className="h-[64%] w-[64%] rounded-full bg-white grid place-items-center shadow-[0_30px_90px_-20px_rgba(227,6,19,0.55)] ring-8 ring-white/10">
            <img src="/images/hto-20nova.png" alt="Hospital de Traumatologia e Ortopedia — Caxias" className="h-[58%] w-auto object-contain" />
          </div>
        </div>
        <style>{"@keyframes hto-g{to{transform:rotate(360deg)}}@keyframes hto-gi{to{transform:translate(-50%,-50%) rotate(-360deg)}}@keyframes hto-a{to{transform:rotate(-360deg)}}@keyframes hto-ai{to{transform:translate(-50%,-50%) rotate(360deg)}}.hto-cw{animation:hto-g linear infinite}.hto-cw-inv{animation:hto-gi linear infinite;transform:translate(-50%,-50%)}.hto-ccw{animation:hto-a linear infinite}.hto-ccw-inv{animation:hto-ai linear infinite;transform:translate(-50%,-50%)}"}</style>
      </div>

      {/* FORMULÁRIO */}
      <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-10 lg:p-14 bg-white relative">
        <div className="w-full max-w-[400px] animate-in fade-in slide-in-from-bottom-4 duration-700">
          <div className="flex lg:hidden justify-center mb-8">
            <img src="/images/hto-20nova.png" alt="HTO Caxias" className="h-24 w-auto object-contain" />
          </div>

          <span className="inline-block h-1 w-10 rounded-full bg-[#e30613] mb-5" />
          <h2 className="text-3xl font-bold text-slate-900 tracking-tight">Acesso ao sistema</h2>
          <p className="text-slate-500 text-sm mt-2">Entre com suas credenciais para continuar.</p>

          {error && (
            <div role="alert" className="flex items-center gap-3 p-3.5 mt-6 bg-red-50 border border-red-200 text-red-700 rounded-xl animate-in slide-in-from-top-2 duration-300">
              <AlertCircle className="h-5 w-5 text-red-500 shrink-0" />
              <p className="text-sm font-semibold">{error}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5 mt-8">
            <div className="space-y-1.5">
              <Label htmlFor="usuario" className="text-xs font-semibold text-slate-600">Usuário</Label>
              <div className="relative">
                <UserRound className="absolute left-4 top-1/2 -translate-y-1/2 h-[18px] w-[18px] text-slate-400" />
                <Input id="usuario" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="seu.usuario"
                  className="h-12 pl-11 pr-4 bg-slate-50 border-slate-200 rounded-xl text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:border-[#e30613] focus:bg-white focus-visible:ring-4 focus-visible:ring-red-100 transition-all"
                  required autoComplete="username" autoFocus />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="senha" className="text-xs font-semibold text-slate-600">Senha</Label>
              <div className="relative">
                <LockKeyhole className="absolute left-4 top-1/2 -translate-y-1/2 h-[18px] w-[18px] text-slate-400" />
                <Input id="senha" type={showPassword ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)}
                  onKeyUp={(e) => setCapsLock(e.getModifierState("CapsLock"))} onBlur={() => setCapsLock(false)}
                  placeholder="Digite sua senha"
                  className="h-12 pl-11 pr-12 bg-slate-50 border-slate-200 rounded-xl text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:border-[#e30613] focus:bg-white focus-visible:ring-4 focus-visible:ring-red-100 transition-all"
                  required autoComplete="current-password" />
                <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-all">
                  {showPassword ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
                </button>
              </div>
              {capsLock && <p className="text-xs font-semibold text-amber-600 flex items-center gap-1.5 mt-1.5"><AlertCircle className="h-3.5 w-3.5" /> Caps Lock está ativado</p>}
            </div>

            <Button type="submit" disabled={isLoading}
              className="w-full h-12 rounded-xl bg-[#e30613] hover:bg-[#c20510] text-white font-semibold text-sm shadow-lg shadow-red-600/25 hover:-translate-y-0.5 transition-all duration-300 group disabled:opacity-80">
              {isLoading ? (
                <span className="flex items-center gap-2.5"><Loader2 className="h-5 w-5 animate-spin" /> Verificando...</span>
              ) : (
                <span className="flex items-center gap-2.5">Entrar <ArrowRight className="h-5 w-5 group-hover:translate-x-1 transition-transform" /></span>
              )}
            </Button>
          </form>
        </div>
        <p className="absolute bottom-6 inset-x-0 text-center text-[11px] text-slate-400 font-medium">Desenvolvido por Guilherme Santos - Avero Agency</p>
      </div>
    </div>
  )
}

export default function HomePage() {
  return (
    <AuthProvider>
      <LoginForm />
    </AuthProvider>
  )
}
