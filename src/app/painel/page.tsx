"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { createBrowserClient } from "@supabase/ssr"
import { Volume2, VolumeX, FlaskConical, Stethoscope, RotateCcw, CalendarClock, DoorOpen, BellRing, Users, Info, Clock } from "lucide-react"
import { PAINEL_IMAGEM_PREFIXO, PAINEL_RODIZIO_KEY, PAINEL_RODIZIO_PADRAO } from "@/lib/painel-imagens"

// ============================================================
// PAINEL DE CHAMADA — exibido na TV da recepção.
// Escuta a tabela "chamadas" (Supabase Realtime) e anuncia
// cada nova chamada com aviso sonoro e voz. Quando termina de
// chamar, mostra as imagens configuradas pelo admin em rodízio
// (settings "painel_imagem*", tempo em "painel_rodizio").
// ============================================================

type Chamada = {
  id: string
  tipo: "exame" | "consulta" | "retorno"
  paciente: string
  exame: string | null
  consultorio: string | null
  chamado_por?: string | null
  created_at: string
}

const HISTORY_SIZE = 5
const HIGHLIGHT_MS = 12000 // tempo mínimo de destaque quando há outras chamadas esperando
const MOSTRAR_CHAMADA_MS = 10000 // depois de anunciar, quanto tempo a chamada fica na tela antes da imagem
const POLL_MS = 20000 // verificação de segurança caso o realtime caia
const IMAGEM_POLL_MS = 60000 // verifica se o admin trocou as imagens
// Só uma aba por navegador anuncia cada chamada: a primeira a gravar o seu código na frente das outras vence
async function reivindicarVoz(id: string) {
  try {
    const chave = `painel_voz_${id}`
    const meu = Math.random().toString(36).slice(2)
    if (localStorage.getItem(chave)) return false
    localStorage.setItem(chave, meu)
    await new Promise(r => setTimeout(r, 120))
    const vencedor = localStorage.getItem(chave) === meu
    setTimeout(() => { try { localStorage.removeItem(chave) } catch {} }, 5 * 60 * 1000)
    return vencedor
  } catch {
    return true
  }
}
let vozFixa: SpeechSynthesisVoice | null = null // a voz é escolhida UMA vez: trocar de voz entre falas faz o Chrome travar
let uttAtual: SpeechSynthesisUtterance | null = null // referência fixa: sem ela o navegador pode descartar a fala no meio
const VEZES_ANUNCIO = 2 // quantas vezes a voz repete cada chamada

const TIPO_LABEL: Record<Chamada["tipo"], string> = {
  exame: "Exame",
  consulta: "Consulta",
  retorno: "Retorno",
}

// Cor de cada tipo de chamada (classes completas para o Tailwind encontrar)
const TEMA: Record<Chamada["tipo"], { barra: string; texto: string; pill: string; destaque: string }> = {
  exame: { barra: "bg-violet-500", texto: "text-violet-300", pill: "bg-violet-50 text-violet-700 border-violet-200", destaque: "text-violet-600" },
  consulta: { barra: "bg-teal-400", texto: "text-teal-300", pill: "bg-teal-50 text-teal-700 border-teal-200", destaque: "text-teal-600" },
  retorno: { barra: "bg-red-500", texto: "text-red-300", pill: "bg-red-50 text-red-700 border-red-200", destaque: "text-red-600" },
}

// Recados do rodapé (revezam a cada RODAPE_MS)
const RECADOS = [
  "Aguarde ser chamado pelo nome no painel e pelo aviso sonoro.",
  "Tenha em mãos documento com foto, Cartão SUS e encaminhamento.",
  "Prioridade: idosos 60+, gestantes, lactantes e pessoas com deficiência.",
  "Mantenha seu telefone atualizado na recepção.",
]
const RODAPE_MS = 9000

// Vinheta de boas-vindas: aparece de tempos em tempos quando ninguém está sendo chamado
const BOAS_VINDAS_INTERVALO_MS = 3 * 60 * 1000
const BOAS_VINDAS_DURACAO_MS = 8000

// Destino dividido em rótulo + valor para o cartão (ex.: "CONSULTÓRIO" + "01")
function destinoPartes(c: Chamada): { rotulo: string; valor: string; numero: boolean } {
  if (c.tipo === "exame") return { rotulo: "Exame", valor: c.exame || "Exame", numero: false }
  const d = c.consultorio || ""
  const m = d.match(/^(.*?)\s*(\d+)$/)
  if (m) return { rotulo: m[1] || "Sala", valor: m[2], numero: true }
  return { rotulo: "Dirija-se ao", valor: d || TIPO_LABEL[c.tipo], numero: false }
}

// Nome do médico só nas chamadas do consultório
function medicoDe(c: Chamada) {
  return c.tipo !== "exame" && c.chamado_por ? c.chamado_por : null
}

const ICONE_TIPO: Record<Chamada["tipo"], typeof Stethoscope> = {
  exame: FlaskConical,
  consulta: Stethoscope,
  retorno: CalendarClock,
}

function destinoDe(c: Chamada) {
  if (c.tipo === "exame") return c.exame || "Exame"
  return c.consultorio || TIPO_LABEL[c.tipo]
}

// Identifica "a mesma chamada" (mesmo paciente para o mesmo destino),
// para que uma rechamada não apareça repetida no histórico.
function chaveDe(c: Chamada) {
  return `${c.tipo}|${c.paciente}|${destinoDe(c)}`
}

function semRepetidos(lista: Chamada[], atual: Chamada | null) {
  const vistos = new Set<string>(atual ? [chaveDe(atual)] : [])
  return lista.filter(c => {
    const k = chaveDe(c)
    if (vistos.has(k)) return false
    vistos.add(k)
    return true
  })
}

function textoFalado(c: Chamada) {
  const nome = c.paciente.toLowerCase()
  if (c.tipo === "exame") {
    return `${nome}. Comparecer ao exame: ${(c.exame || "").replace(/•/g, ",").toLowerCase()}.`
  }
  return `${nome}. Comparecer ao ${(c.consultorio || TIPO_LABEL[c.tipo]).toLowerCase()}.`
}

function horaCurta(iso: string) {
  return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
}

// "agora", "há 12 min", "há 1h 05"
function haQuantoTempo(iso: string, agora: Date | null) {
  if (!agora) return ""
  const min = Math.max(0, Math.floor((agora.getTime() - new Date(iso).getTime()) / 60000))
  if (min < 1) return "agora"
  if (min < 60) return `há ${min} min`
  const h = Math.floor(min / 60)
  return `há ${h}h ${String(min % 60).padStart(2, "0")}`
}

function startOfTodayISO() {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d.toISOString()
}

const esperar = (ms: number) => new Promise(r => setTimeout(r, ms))

// Tela de boas-vindas: fixa = tela de espera padrão; sem fixa = vinheta que entra e sai
function BoasVindas({ fixa = false }: { fixa?: boolean }) {
  // Na tela de espera, a vinheta se repete inteira em ciclos
  const [ciclo, setCiclo] = useState(0)
  useEffect(() => {
    if (!fixa) return
    const t = setInterval(() => setCiclo(c => c + 1), BOAS_VINDAS_DURACAO_MS)
    return () => clearInterval(t)
  }, [fixa])

  return (
    <div className={`absolute inset-0 z-10 flex flex-col items-center justify-center text-center text-white bg-gradient-to-br from-[#0a2350] via-[#0d2f6b] to-[#0a2350] overflow-hidden ${fixa ? "" : "painel-bv"}`}>
      <div className="absolute -left-40 -top-40 h-[36rem] w-[36rem] rounded-full bg-white/[0.04] painel-bv-orbe" />
      <div className="absolute -right-48 -bottom-48 h-[40rem] w-[40rem] rounded-full bg-white/[0.035] painel-bv-orbe" />
      <div key={ciclo} className={`relative flex flex-col items-center ${fixa ? "painel-bv" : ""}`}>
      <div className="relative h-48 w-48 rounded-[3rem] bg-white flex items-center justify-center shadow-[0_30px_80px_rgba(0,0,0,0.35)] painel-bv-logo">
        <img src="/images/hto-20nova.png" alt="HTO Caxias" className="h-40 w-40 object-contain" />
      </div>
      <p className="relative mt-12 text-3xl font-bold uppercase tracking-[0.45em] text-white/75 painel-bv-l1">Bem-vindo(a) ao</p>
      <p className="relative mt-3 font-black font-space uppercase tracking-tight leading-none text-[clamp(4rem,8vw,9rem)] painel-bv-l2">HTO Caxias</p>
      <div className="relative mt-8 h-1.5 w-64 rounded-full bg-red-500 painel-bv-linha" />
      <p className="relative mt-8 text-2xl font-semibold text-white/80 painel-bv-l3">Hospital de Traumatologia e Ortopedia</p>
      </div>
      {fixa && (
        <p className="relative mt-14 flex items-center gap-3 text-lg font-bold uppercase tracking-[0.35em] text-white/55">
          <Volume2 className="h-6 w-6 painel-pulso" /> Aguardando chamadas
        </p>
      )}
    </div>
  )
}

export default function PainelPage() {
  const supabase = useMemo(
    () => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!),
    []
  )

  const [atual, setAtual] = useState<Chamada | null>(null)
  const [historico, setHistorico] = useState<Chamada[]>([])
  const [imagens, setImagens] = useState<string[]>([])
  const [indiceImagem, setIndiceImagem] = useState(0)
  const [rodizioMs, setRodizioMs] = useState(PAINEL_RODIZIO_PADRAO * 1000)
  const [mostrarImagem, setMostrarImagem] = useState(false)
  const [somBloqueado, setSomBloqueado] = useState(false)
  const [online, setOnline] = useState(false)
  const [agora, setAgora] = useState<Date | null>(null)
  const [flash, setFlash] = useState(0)
  const [mouseVisivel, setMouseVisivel] = useState(false)
  const [recado, setRecado] = useState(0)
  const [boasVindas, setBoasVindas] = useState(0) // 0 = escondida; muda o número a cada exibição

  const vistos = useRef<Set<string>>(new Set())
  const fila = useRef<Chamada[]>([])
  const processando = useRef(false)
  const audioCtx = useRef<AudioContext | null>(null)
  const atualRef = useRef<Chamada | null>(null)
  const imagensRef = useRef<string[]>([])
  const imagemVersao = useRef<string | null>(null)
  const timerImagem = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Relógio
  useEffect(() => {
    setAgora(new Date())
    const t = setInterval(() => setAgora(new Date()), 1000)
    return () => clearInterval(t)
  }, [])

  // ---------- Rodapé: troca o recado ----------
  useEffect(() => {
    const t = setInterval(() => setRecado(r => r + 1), RODAPE_MS)
    return () => clearInterval(t)
  }, [])

  // ---------- Vinheta de boas-vindas ----------
  useEffect(() => {
    let esconder: ReturnType<typeof setTimeout> | null = null
    const t = setInterval(() => {
      if (atualRef.current) return // nunca por cima de uma chamada
      setBoasVindas(n => n + 1)
      if (esconder) clearTimeout(esconder)
      esconder = setTimeout(() => setBoasVindas(0), BOAS_VINDAS_DURACAO_MS)
    }, BOAS_VINDAS_INTERVALO_MS)
    return () => { clearInterval(t); if (esconder) clearTimeout(esconder) }
  }, [])

  // ---------- App instalável (tela inicial da TV) ----------
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/painel-sw.js", { scope: "/painel" }).catch(e => console.error(e))
    }
  }, [])

  // ---------- Mouse: aparece ao mexer, some depois de 3s parado ----------
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined
    const mexeu = () => {
      setMouseVisivel(true)
      if (t) clearTimeout(t)
      t = setTimeout(() => setMouseVisivel(false), 3000)
    }
    window.addEventListener("mousemove", mexeu)
    window.addEventListener("pointerdown", mexeu)
    return () => {
      if (t) clearTimeout(t)
      window.removeEventListener("mousemove", mexeu)
      window.removeEventListener("pointerdown", mexeu)
    }
  }, [])

  // ---------- Som e tela cheia automáticos ----------
  // O navegador pode bloquear som/tela cheia sem um clique. Abrindo pelo
  // PAINEL.bat (modo quiosque) nada é bloqueado. Se for bloqueado, o
  // primeiro clique ou tecla em qualquer lugar libera, sem tela de confirmação.
  useEffect(() => {
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      audioCtx.current = new Ctx()
      audioCtx.current.resume().catch(() => {})
    } catch (e) {
      console.error(e)
    }
    window.speechSynthesis?.getVoices()
    window.speechSynthesis?.addEventListener?.("voiceschanged", () => window.speechSynthesis.getVoices())

    const verificar = setTimeout(() => {
      if (audioCtx.current && audioCtx.current.state !== "running") setSomBloqueado(true)
    }, 800)

    document.documentElement.requestFullscreen?.().catch(() => {})

    const liberar = () => {
      audioCtx.current?.resume().then(() => setSomBloqueado(false)).catch(() => {})
      if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {})
    }
    window.addEventListener("pointerdown", liberar)
    window.addEventListener("keydown", liberar)

    return () => {
      clearTimeout(verificar)
      window.removeEventListener("pointerdown", liberar)
      window.removeEventListener("keydown", liberar)
      audioCtx.current?.close().catch(() => {})
    }
  }, [])

  const tocarAviso = useCallback(async () => {
    const ctx = audioCtx.current
    if (!ctx || ctx.state !== "running") return
    const notas = [659.25, 880, 1046.5] // Mi, Lá, Dó
    notas.forEach((freq, i) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = "sine"
      osc.frequency.value = freq
      const inicio = ctx.currentTime + i * 0.28
      gain.gain.setValueAtTime(0, inicio)
      gain.gain.linearRampToValueAtTime(0.35, inicio + 0.03)
      gain.gain.exponentialRampToValueAtTime(0.001, inicio + 0.6)
      osc.connect(gain).connect(ctx.destination)
      osc.start(inicio)
      osc.stop(inicio + 0.65)
    })
    await esperar(1100)
  }, [])

  const falar = useCallback((texto: string) => {
    return new Promise<void>(resolve => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) return resolve()
      const synth = window.speechSynthesis
      let acabou = false
      const terminar = () => {
        if (acabou) return
        acabou = true
        clearTimeout(limite)
        clearTimeout(naoComecou)
        resolve()
      }

      const escolherVoz = () => {
        if (vozFixa) return vozFixa
        const vozes = synth.getVoices()
        if (vozes.length === 0) return undefined
        const pt = vozes.filter(v => v.lang?.toLowerCase().replace("_", "-").startsWith("pt"))
        const masculina = (v: SpeechSynthesisVoice) => /daniel|antonio|ant[oô]nio|felipe|jorge|ricardo|male|masculin/i.test(v.name)
        const feminina = (v: SpeechSynthesisVoice) => /maria|francisca|luciana|fernanda|vit[oó]ria|thalita|camila|helena|female|feminin/i.test(v.name)
        const brasil = (v: SpeechSynthesisVoice) => v.lang?.toLowerCase().replace("_", "-") === "pt-br"
        // Voz masculina instalada no computador (ex.: Microsoft Daniel). As vozes "Google" vêm da
        // internet e são as que travam; só entram se não houver outra.
        vozFixa = pt.find(v => masculina(v) && v.localService && brasil(v))
          || pt.find(v => masculina(v) && v.localService)
          || pt.find(v => masculina(v) && !/google/i.test(v.name))
          || pt.find(v => masculina(v))
          || pt.find(v => v.localService && !feminina(v))
          || pt.find(v => !/google/i.test(v.name) && !feminina(v))
          || pt[0] || null
        return vozFixa || undefined
      }

      // O Chrome às vezes engole o speak() logo depois do cancel() e nunca dispara onend.
      // Por isso: espera curta depois do cancel, guarda o utterance (evita coleta de lixo),
      // e se a voz não começar em 2,5s, tenta de novo uma vez.
      const tocar = (tentativa: number) => {
        if (acabou) return
        const u = new SpeechSynthesisUtterance(texto)
        uttAtual = u
        u.lang = "pt-BR"
        u.rate = 0.9
        const voz = escolherVoz()
        if (voz) u.voice = voz
        u.onstart = () => {
          clearTimeout(naoComecou)
          // Já está falando: só desiste se passar MUITO do tempo esperado. Antes o limite cortava a fala
          // no meio quando a voz demorava a iniciar, e ela recomeçava ("Guilherme, Guilherme...").
          clearTimeout(limite)
          limite = setTimeout(() => { if (synth.speaking || synth.pending) synth.cancel(); terminar() }, texto.length * 250 + 10000)
        }
        u.onend = terminar
        u.onerror = terminar
        // Só tenta de novo se NADA estiver falando nem na fila. Cancelar uma fala que já começou
        // é o que fazia a voz repetir o começo ("Guilherme, Guilherme, Guilherme Santos...").
        naoComecou = setTimeout(() => {
          if (acabou) return
          if (synth.speaking || synth.pending) return
          if (tentativa < 2) tocar(tentativa + 1)
          else terminar()
        }, 3500)
        synth.speak(u)
      }

      // Tempo máximo proporcional ao texto (nunca trava a fila por 15s)
      // Antes de a voz começar, a Windows pode levar vários segundos para carregá-la: espera até 20 s
      let limite = setTimeout(() => { if (synth.speaking || synth.pending) synth.cancel(); terminar() }, 20000)
      let naoComecou: ReturnType<typeof setTimeout> = setTimeout(() => {}, 0)

      // Só cancela se houver algo preso; cancelar com a voz parada corta/repete o início da frase
      if (synth.speaking || synth.pending) synth.cancel()
      // Na primeira fala a lista de vozes pode ainda estar vazia: espera carregar (até 1,5 s),
      // senão a 1ª repetição sai com a voz padrão e a 2ª com outra — e é aí que trava.
      const iniciar = () => setTimeout(() => tocar(1), 50)
      if (vozFixa || synth.getVoices().length > 0) iniciar()
      else {
        let feito = false
        const go = () => { if (feito) return; feito = true; synth.removeEventListener?.("voiceschanged", go); iniciar() }
        synth.addEventListener?.("voiceschanged", go)
        setTimeout(go, 1500)
      }
    })
  }, [])

  // ---------- Troca para a imagem fixa ----------
  const cancelarImagem = useCallback(() => {
    if (timerImagem.current) clearTimeout(timerImagem.current)
    timerImagem.current = null
  }, [])

  const irParaImagem = useCallback(() => {
    timerImagem.current = null
    if (imagensRef.current.length === 0) return // sem imagem configurada: a última chamada continua na tela
    const anterior = atualRef.current
    if (anterior) {
      setHistorico(h => semRepetidos([anterior, ...h], null).slice(0, HISTORY_SIZE))
    }
    atualRef.current = null
    setAtual(null)
    setIndiceImagem(i => i + 1) // volta já na próxima imagem do rodízio
    setMostrarImagem(true)
  }, [])

  const agendarImagem = useCallback(() => {
    cancelarImagem()
    timerImagem.current = setTimeout(irParaImagem, MOSTRAR_CHAMADA_MS)
  }, [cancelarImagem, irParaImagem])

  // ---------- Fila de anúncios (uma chamada por vez) ----------
  const processarFila = useCallback(async () => {
    if (processando.current) return
    processando.current = true
    cancelarImagem()
    try {
      while (fila.current.length > 0) {
        const c = fila.current.shift()!
        const anterior = atualRef.current
        setHistorico(h => {
          const base = anterior && anterior.id !== c.id ? [anterior, ...h] : h
          return semRepetidos(base, c).slice(0, HISTORY_SIZE)
        })
        atualRef.current = c
        setAtual(c)
        setMostrarImagem(false)
        setFlash(f => f + 1)

        const inicio = Date.now()
        // Se o painel estiver aberto em mais de uma aba/janela deste navegador, só UMA fala
        // (senão cada aba repete a chamada, com vozes e tempos diferentes).
        if (await reivindicarVoz(c.id)) {
          await tocarAviso()
          for (let i = 0; i < VEZES_ANUNCIO; i++) {
            if (i > 0) await esperar(600)
            await falar(textoFalado(c))
          }
        }
        // Só segura o destaque se houver mais chamadas esperando
        if (fila.current.length > 0) {
          const restante = HIGHLIGHT_MS - (Date.now() - inicio)
          if (restante > 0) await esperar(restante)
        }
      }
    } finally {
      processando.current = false
      agendarImagem()
    }
  }, [falar, tocarAviso, cancelarImagem, agendarImagem])

  const receber = useCallback((c: Chamada) => {
    if (vistos.current.has(c.id)) return
    vistos.current.add(c.id)
    fila.current.push(c)
    processarFila()
  }, [processarFila])

  // ---------- Imagens configuradas pelo admin ----------
  const carregarImagem = useCallback(async () => {
    // Primeiro só as datas de alteração: baixa as imagens apenas se algo mudou
    const [{ data: meta }, { data: rod }] = await Promise.all([
      supabase.from("settings").select("key, updated_at").like("key", `${PAINEL_IMAGEM_PREFIXO}%`).order("key"),
      supabase.from("settings").select("value").eq("key", PAINEL_RODIZIO_KEY).maybeSingle(),
    ])
    const seg = parseInt(rod?.value || "")
    setRodizioMs((seg > 0 ? seg : PAINEL_RODIZIO_PADRAO) * 1000)

    const versao = (meta || []).map((m: any) => `${m.key}@${m.updated_at}`).join("|") || "nenhuma"
    if (versao === imagemVersao.current) return
    imagemVersao.current = versao

    const { data } = await supabase
      .from("settings")
      .select("key, value")
      .like("key", `${PAINEL_IMAGEM_PREFIXO}%`)
      .not("value", "is", null)
      .order("key")
    const lista = (data || []).map((d: any) => d.value as string).filter(Boolean)
    imagensRef.current = lista
    setImagens(lista)

    if (lista.length === 0) {
      setMostrarImagem(false)
    } else if (!processando.current && !timerImagem.current) {
      // Nada sendo anunciado: sai da última chamada (se houver) e vai para as imagens
      irParaImagem()
    }
  }, [supabase, irParaImagem])

  useEffect(() => {
    const t = setInterval(carregarImagem, IMAGEM_POLL_MS)
    return () => clearInterval(t)
  }, [carregarImagem])

  // ---------- Carga inicial + realtime + verificação periódica ----------
  useEffect(() => {
    let ativo = true

    async function carregarInicial() {
      const [, { data, error }] = await Promise.all([
        carregarImagem(),
        supabase
          .from("chamadas")
          .select("id, tipo, paciente, exame, consultorio, chamado_por, created_at")
          .gte("created_at", startOfTodayISO())
          .order("created_at", { ascending: false })
          .limit(30),
      ])
      if (error || !ativo) return
      const lista = (data || []) as Chamada[]
      lista.forEach(c => vistos.current.add(c.id))

      if (imagensRef.current.length > 0) {
        // Ao abrir, já mostra a imagem; as chamadas de hoje vão para o histórico
        setHistorico(semRepetidos(lista, null).slice(0, HISTORY_SIZE))
        setMostrarImagem(true)
      } else if (lista.length > 0) {
        atualRef.current = lista[0]
        setAtual(lista[0])
        setHistorico(semRepetidos(lista.slice(1), lista[0]).slice(0, HISTORY_SIZE))
      }
    }

    async function verificarNovas() {
      const { data, error } = await supabase
        .from("chamadas")
        .select("id, tipo, paciente, exame, consultorio, chamado_por, created_at")
        .gte("created_at", startOfTodayISO())
        .order("created_at", { ascending: false })
        .limit(10)
      if (error || !ativo) return
      ;((data || []) as Chamada[]).reverse().forEach(receber)
    }

    carregarInicial()

    const canal = supabase
      .channel("painel-chamadas")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "chamadas" }, payload => {
        receber(payload.new as Chamada)
      })
      .subscribe(status => {
        setOnline(status === "SUBSCRIBED")
        if (status === "SUBSCRIBED") verificarNovas()
      })

    const poll = setInterval(verificarNovas, POLL_MS)

    return () => {
      ativo = false
      clearInterval(poll)
      cancelarImagem()
      supabase.removeChannel(canal)
    }
  }, [supabase, receber, carregarImagem, cancelarImagem])

  const repetirAtual = useCallback(async () => {
    if (!atualRef.current) return
    await tocarAviso()
    await falar(textoFalado(atualRef.current))
  }, [falar, tocarAviso])

  const exibirImagem = mostrarImagem && imagens.length > 0 && !atual
  const indiceVisivel = imagens.length ? indiceImagem % imagens.length : 0

  // Rodízio: com mais de uma imagem na tela, troca a cada X segundos
  useEffect(() => {
    if (!exibirImagem || imagens.length < 2) return
    const t = setInterval(() => setIndiceImagem(i => i + 1), rodizioMs)
    return () => clearInterval(t)
  }, [exibirImagem, imagens.length, rodizioMs])

  const IconeTipo = atual ? ICONE_TIPO[atual.tipo] : Stethoscope
  const partesAtual = atual ? destinoPartes(atual) : null
  const medicoAtual = atual ? medicoDe(atual) : null

  return (
    <div className={`fixed inset-0 z-50 flex flex-col bg-[#eaf0f8] text-[#0b2550] font-outfit overflow-hidden select-none ${mouseVisivel ? "cursor-default" : "cursor-none"}`}>
      {/* ================= Cabeçalho ================= */}
      <header className="relative flex items-center justify-between h-[112px] px-12 shrink-0 overflow-hidden bg-gradient-to-r from-[#0a2350] via-[#0d2f6b] to-[#0a2350] text-white">
        {/* formas de fundo */}
        <div className="absolute -left-24 -top-24 h-72 w-[38rem] rotate-[-8deg] rounded-[4rem] bg-white/[0.04]" />
        <div className="absolute right-[18%] -bottom-32 h-72 w-[40rem] rotate-[10deg] rounded-[4rem] bg-white/[0.035]" />

        <div className="relative flex items-center gap-7">
          <div className="h-[78px] w-[78px] rounded-[22px] bg-white flex items-center justify-center shadow-[0_10px_30px_rgba(0,0,0,0.25)]">
            <img src="/images/hto-20nova.png" alt="HTO Caxias" className="h-[64px] w-[64px] object-contain" />
          </div>
          <div className="h-14 w-px bg-white/25" />
          <div className="leading-none">
            <h1 className="text-[2.35rem] font-black font-space tracking-tight uppercase">Painel de Chamada</h1>
            <p className="mt-2.5 text-[0.85rem] font-semibold text-white/75 uppercase tracking-[0.32em]">
              Hospital de Traumatologia e Ortopedia · Caxias
            </p>
          </div>
        </div>

        <div className="relative flex items-center gap-6">
          {somBloqueado && (
            <span className="flex items-center gap-2 h-11 px-5 rounded-full bg-amber-400/15 border border-amber-300/50 text-sm font-bold uppercase tracking-wider text-amber-200" title="Clique na tela para liberar o som">
              <VolumeX className="h-5 w-5" /> Toque na tela p/ som
            </span>
          )}
          <span
            title={online ? "Conectado em tempo real" : "Reconectando..."}
            className={`flex items-center gap-3 h-12 px-6 rounded-full border-2 text-base font-bold uppercase tracking-wide ${online ? "border-emerald-400/70 text-white" : "border-amber-300/70 text-amber-100"}`}
          >
            <span className="relative flex h-3.5 w-3.5">
              {online && <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-70 animate-ping" />}
              <span className={`relative inline-flex h-3.5 w-3.5 rounded-full ${online ? "bg-emerald-400" : "bg-amber-300"}`} />
            </span>
            {online ? "Ao vivo" : "Reconectando"}
          </span>
          {atual && (
            <button
              onClick={repetirAtual}
              title="Repetir anúncio"
              className="h-12 w-12 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 border border-white/20 cursor-pointer"
            >
              <RotateCcw className="h-5 w-5" />
            </button>
          )}
          <div className="h-14 w-px bg-white/25" />
          <div className="text-right">
            <p className="text-[3.4rem] font-black font-space tabular-nums leading-none tracking-tight">
              {agora ? agora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "--:--"}
            </p>
            <p className="mt-1.5 text-sm font-semibold text-white/80 first-letter:uppercase">
              {agora ? agora.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" }) : ""}
            </p>
          </div>
        </div>
      </header>

      <div className="flex-1 grid grid-cols-[1fr_minmax(400px,29%)] min-h-0">
        {/* ================= Área principal ================= */}
        <section className="relative min-h-0 overflow-hidden bg-white">
          {/* Imagens: ocupam a área toda, troca com transição suave */}
          {imagens.map((src, i) => (
            <img
              key={i}
              src={src}
              alt="Informativo"
              className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-1000 ease-in-out ${exibirImagem && i === indiceVisivel ? "opacity-100" : "opacity-0"}`}
            />
          ))}

          {exibirImagem && imagens.length > 1 && (
            <>
              <div className="absolute inset-x-0 bottom-0 h-1.5 bg-black/10">
                <div key={indiceImagem} className="h-full bg-[#0d2f6b] painel-progresso" style={{ animationDuration: `${rodizioMs}ms` }} />
              </div>
              <div className="absolute bottom-5 right-6 flex gap-2 rounded-full bg-[#0a2350]/70 backdrop-blur px-3 py-2">
                {imagens.map((_, i) => (
                  <span key={i} className={`h-2 rounded-full transition-all duration-500 ${i === indiceVisivel ? "w-6 bg-white" : "w-2 bg-white/40"}`} />
                ))}
              </div>
            </>
          )}

          {atual && partesAtual ? (
            /* ----- Chamada em destaque ----- */
            <div key={flash} className="absolute inset-0 flex items-center justify-center px-16 text-center bg-gradient-to-br from-white via-[#f3f7fd] to-[#e4ecf8] painel-flash">
              <div className="absolute -left-40 -bottom-40 h-[34rem] w-[34rem] rounded-full bg-[#0d2f6b]/[0.04]" />
              <div className="absolute -right-32 -top-32 h-[28rem] w-[28rem] rounded-full bg-[#0d2f6b]/[0.05]" />

              <div className="relative w-full">
                <div className="flex items-center justify-center gap-4">
                  <span className="flex items-center gap-3 h-12 px-6 rounded-full bg-[#0a2350] text-white text-lg font-bold uppercase tracking-[0.25em]">
                    <BellRing className="h-5 w-5 painel-sino" /> Chamando
                  </span>
                  <span className={`flex items-center gap-3 h-12 px-6 rounded-full border-2 text-lg font-bold uppercase tracking-[0.25em] ${TEMA[atual.tipo].pill}`}>
                    <IconeTipo className="h-5 w-5" /> {TIPO_LABEL[atual.tipo]}
                  </span>
                </div>

                <h2 className="mt-10 font-black font-space uppercase leading-[1.02] tracking-tight text-[#0a2350] text-[clamp(3rem,6.4vw,8.5rem)] break-words">
                  {atual.paciente}
                </h2>

                <div className="mt-12 inline-flex items-stretch max-w-full rounded-[2rem] bg-[#0a2350] text-white overflow-hidden shadow-[0_24px_60px_rgba(10,35,80,0.35)]">
                  <span className={`w-3 shrink-0 ${TEMA[atual.tipo].barra}`} />
                  <span className="flex items-center gap-8 pl-10 pr-12 py-7 min-w-0">
                    <span className="text-left min-w-0">
                      <span className="block text-base font-bold uppercase tracking-[0.3em] text-white/70">
                        {partesAtual.numero ? "Dirija-se ao" : atual.tipo === "exame" ? "Comparecer ao exame" : "Dirija-se ao"}
                      </span>
                      <span className="block mt-1 font-black font-space uppercase leading-tight text-[clamp(1.75rem,3.2vw,4rem)] break-words">
                        {partesAtual.numero ? `${partesAtual.rotulo} ${partesAtual.valor}` : partesAtual.valor}
                      </span>
                      {medicoAtual && (
                        <span className="block mt-2 text-[clamp(1.1rem,1.6vw,1.9rem)] font-semibold text-white/85">Com {medicoAtual}</span>
                      )}
                    </span>
                    {atual.tipo === "exame" ? (
                      <IconeTipo className="h-16 w-16 shrink-0 text-white/80" />
                    ) : (
                      <DoorOpen className="h-16 w-16 shrink-0 text-white/80" />
                    )}
                  </span>
                </div>

                <p className="mt-8 text-xl font-semibold text-[#0b2550]/60 tabular-nums">Chamado às {horaCurta(atual.created_at)}</p>
              </div>
            </div>
          ) : !exibirImagem ? (
            /* ----- Sem chamada e sem imagem: boas-vindas (padrão) ----- */
            <BoasVindas fixa />
          ) : null}

          {/* ----- Vinheta de boas-vindas (de tempos em tempos, por cima das imagens) ----- */}
          {boasVindas > 0 && !atual && exibirImagem && <BoasVindas key={boasVindas} />}
        </section>

        {/* ================= Últimas chamadas ================= */}
        <aside className="relative min-h-0 flex flex-col bg-[#f6f9fd] border-l border-[#0a2350]/10 shadow-[-12px_0_40px_rgba(10,35,80,0.06)]">
          <div className="flex items-center gap-4 px-8 pt-8 pb-5 shrink-0">
            <Users className="h-7 w-7 text-[#0a2350]" />
            <h3 className="text-xl font-black uppercase tracking-[0.18em] text-[#0a2350] whitespace-nowrap">Últimas chamadas</h3>
            <div className="h-px flex-1 bg-[#0a2350]/20" />
          </div>

          <ul className="flex-1 overflow-hidden px-6 pb-6 space-y-3.5">
            {historico.length === 0 && (
              <li className="px-2 py-4 text-[#0b2550]/45 font-bold uppercase tracking-wider">Nenhuma chamada anterior</li>
            )}
            {historico.map((c, i) => {
              const t = TEMA[c.tipo]
              const d = destinoPartes(c)
              const medico = medicoDe(c)
              return (
                <li
                  key={c.id}
                  className="relative overflow-hidden rounded-2xl bg-[#0a2350] text-white pl-7 pr-6 pt-3.5 pb-3 shadow-[0_10px_24px_rgba(10,35,80,0.18)]"
                  style={{ opacity: Math.max(0.55, 1 - i * 0.09) }}
                >
                  <span className={`absolute left-0 top-0 bottom-0 w-2 ${t.barra}`} />
                  <div className="flex items-center gap-5">
                    <div className="min-w-0 flex-1">
                      <p className={`text-sm font-black uppercase tracking-[0.2em] ${t.texto}`}>
                        {TIPO_LABEL[c.tipo]}
                      </p>
                      <p className="mt-0.5 text-[1.55rem] font-black font-space uppercase leading-tight truncate">{c.paciente}</p>
                      {medico ? (
                        <p className="text-base font-semibold text-white/80 truncate">Com {medico}</p>
                      ) : !d.numero ? (
                        <p className="text-base font-semibold text-white/80 uppercase truncate">{d.valor}</p>
                      ) : null}
                    </div>
                    {d.numero && (
                      <div className="text-right shrink-0">
                        <p className="text-xs font-bold uppercase tracking-widest text-white/70">{d.rotulo}</p>
                        <p className="text-[2.6rem] font-black font-space leading-none tabular-nums">{d.valor}</p>
                      </div>
                    )}
                  </div>
                  <div className="mt-2.5 pt-2.5 border-t border-white/10 flex items-center gap-2.5">
                    <Clock className="h-5 w-5 text-white/70 shrink-0" />
                    <span className="text-base font-semibold text-white/80">
                      Chamado às <span className="font-black text-white tabular-nums">{horaCurta(c.created_at)}</span>
                    </span>
                    <span className="ml-auto shrink-0 rounded-full bg-white/15 px-3 py-0.5 text-sm font-bold text-white tabular-nums">
                      {haQuantoTempo(c.created_at, agora)}
                    </span>
                  </div>
                </li>
              )
            })}
          </ul>
        </aside>
      </div>

      {/* ================= Rodapé com recados ================= */}
      <footer className="relative h-[68px] shrink-0 flex items-center gap-6 px-12 bg-gradient-to-r from-[#0a2350] via-[#0d2f6b] to-[#0a2350] text-white overflow-hidden">
        <span className="flex items-center gap-2.5 h-10 px-5 rounded-full bg-white/10 text-sm font-black uppercase tracking-[0.2em] shrink-0">
          <Info className="h-4 w-4" /> Informações
        </span>
        <p key={recado} className="text-xl font-semibold truncate painel-recado">{RECADOS[recado % RECADOS.length]}</p>
        <p className="ml-auto shrink-0 text-sm font-semibold text-white/60">Desenvolvido por <span className="font-bold text-white/85">Guilherme Santos</span> · Avero Agency</p>
      </footer>

      <style>{`
        @keyframes painelFlash {
          0% { opacity: 0; transform: scale(0.97); }
          12% { opacity: 1; transform: scale(1.01); }
          100% { opacity: 1; transform: scale(1); }
        }
        .painel-flash { animation: painelFlash 1.2s cubic-bezier(0.22, 1, 0.36, 1); }
        @keyframes painelSino {
          0%, 60%, 100% { transform: rotate(0); }
          10%, 30%, 50% { transform: rotate(14deg); }
          20%, 40% { transform: rotate(-14deg); }
        }
        .painel-sino { animation: painelSino 1.6s ease-in-out infinite; transform-origin: top center; }
        @keyframes painelProgresso { from { width: 0%; } to { width: 100%; } }
        .painel-progresso { animation-name: painelProgresso; animation-timing-function: linear; animation-fill-mode: forwards; }
        @keyframes painelRecado { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
        .painel-recado { animation: painelRecado 0.7s ease-out; }
        @keyframes painelBv { 0% { opacity: 0; } 8% { opacity: 1; } 90% { opacity: 1; } 100% { opacity: 0; } }
        .painel-bv { animation: painelBv ${BOAS_VINDAS_DURACAO_MS}ms ease-in-out forwards; }
        @keyframes painelBvLogo { 0% { opacity: 0; transform: scale(0.6) rotate(-8deg); } 60% { transform: scale(1.06) rotate(1deg); } 100% { opacity: 1; transform: scale(1) rotate(0); } }
        .painel-bv-logo { animation: painelBvLogo 0.9s cubic-bezier(.2,.9,.3,1.2) 0.3s both; }
        @keyframes painelBvSobe { from { opacity: 0; transform: translateY(30px); letter-spacing: 0.6em; } to { opacity: 1; transform: translateY(0); } }
        .painel-bv-l1 { animation: painelBvSobe 0.8s ease-out 0.9s both; }
        .painel-bv-l2 { animation: painelBvSobe 0.9s ease-out 1.2s both; }
        .painel-bv-l3 { animation: painelBvSobe 0.8s ease-out 1.7s both; }
        @keyframes painelBvLinha { from { width: 0; } to { width: 16rem; } }
        .painel-bv-linha { animation: painelBvLinha 0.8s ease-out 1.6s both; }
        @keyframes painelBvOrbe { from { transform: scale(0.8); } to { transform: scale(1.15); } }
        .painel-bv-orbe { animation: painelBvOrbe 8s ease-in-out infinite alternate; }
        @keyframes painelPulso { 0%, 100% { opacity: 0.5; } 50% { opacity: 1; } }
        .painel-pulso { animation: painelPulso 2s ease-in-out infinite; }
      `}</style>
    </div>
  )
}
