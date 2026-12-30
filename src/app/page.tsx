"use client"

import type React from "react"
import { useState, useEffect, useRef } from "react"
import { useRouter } from "next/navigation"
import { useAuth, AuthProvider } from "@/lib/auth-context"
import { consultorioDoUsuario } from "@/lib/consultorio"
import { BoasVindas } from "@/components/boas-vindas"
import { FundoGrafico } from "@/components/fundo-grafico"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Eye, EyeOff, AlertCircle, Loader2, ShieldCheck, ArrowRight, LockKeyhole, UserRound,
} from "lucide-react"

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
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-slate-50">
        <div className="flex flex-col items-center gap-5">
          <div className="w-16 h-16 rounded-2xl bg-white border border-slate-200 shadow-lg flex items-center justify-center">
            <Loader2 className="h-8 w-8 text-primary animate-spin" />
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

  return (
    <div className="min-h-screen relative overflow-hidden flex flex-col items-center justify-center p-4 sm:p-8 bg-[#f4f5f7]">
      {boasVindas && (
        <BoasVindas nome={boasVindas.nome} onFechar={() => router.push(boasVindas.destino)} rodape="Abrindo o sistema… toque para continuar"
          mensagem={<>Desejamos a você um excelente trabalho.<br />Ficamos felizes em ter você somando para um atendimento de excelência no <b>HTO Caxias</b>.</>} />
      )}
      <FundoGrafico />
      {/* FORMULÁRIO */}
      <div className="relative w-full max-w-[440px] rounded-3xl bg-white p-7 pb-14 sm:p-10 sm:pb-14 shadow-xl shadow-black/10 flex flex-col justify-center lg:min-h-[min(720px,80vh)]">
        <div className="w-full animate-in fade-in slide-in-from-bottom-4 duration-700">
          <div className="flex justify-center mb-8 lg:mb-12">
            <img src="/images/hto-20nova.png" alt="Hospital de Traumatologia e Ortopedia — Caxias" className="h-24 lg:h-36 w-auto object-contain" />
          </div>

          <h1 className="sr-only">Acesso ao sistema</h1>

          {error && (
            <div role="alert" className="flex items-center gap-3 p-3.5 mt-6 bg-red-50 border border-red-200 text-red-700 rounded-[28px] animate-in slide-in-from-top-2 duration-300">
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
                  className="h-12 pl-11 pr-4 bg-slate-50 border-slate-200 rounded-[28px] text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:border-[#1d4ed8] focus:bg-white focus-visible:ring-4 focus-visible:ring-blue-100 transition-all"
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
                  className="h-12 pl-11 pr-12 bg-slate-50 border-slate-200 rounded-[28px] text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:border-[#1d4ed8] focus:bg-white focus-visible:ring-4 focus-visible:ring-blue-100 transition-all"
                  required autoComplete="current-password" />
                <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-[24px] transition-all">
                  {showPassword ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
                </button>
              </div>
              {capsLock && <p className="text-xs font-semibold text-amber-600 flex items-center gap-1.5 mt-1.5"><AlertCircle className="h-3.5 w-3.5" /> Caps Lock está ativado</p>}
            </div>

            <Button type="submit" disabled={isLoading}
              className="w-full h-12 rounded-[28px] bg-[#1d4ed8] hover:bg-[#1e40af] text-white font-semibold text-sm shadow-lg shadow-blue-700/25 hover:-translate-y-0.5 transition-all duration-300 group disabled:opacity-80">
              {isLoading ? (
                <span className="flex items-center gap-2.5"><Loader2 className="h-5 w-5 animate-spin" /> Verificando...</span>
              ) : (
                <span className="flex items-center gap-2.5">Entrar <ArrowRight className="h-5 w-5 group-hover:translate-x-1 transition-transform" /></span>
              )}
            </Button>
          </form>
        </div>
        <p className="absolute bottom-5 inset-x-4 text-center text-[11px] text-slate-500 font-medium">Desenvolvido por Guilherme Santos - Avero Agency</p>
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
