"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { createBrowserClient } from "@supabase/ssr"
import { Volume2, VolumeX, FlaskConical, Stethoscope, RotateCcw, CalendarClock, DoorOpen, BellRing, History, Info, Clock, Ticket, ClipboardCheck } from "lucide-react"
import { AvisoSenha, AVISO_SENHA_DURACAO_MS } from "@/components/aviso-senha"
import { BoasVindasSus } from "@/components/boas-vindas-sus"
import { FundoGrafico } from "@/components/fundo-grafico"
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
  tipo: "exame" | "consulta" | "retorno" | "triagem" | "senha"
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
  triagem: "Triagem",
  senha: "Senha",
}

// Recados do rodapé (revezam a cada RODAPE_MS)
const RECADOS = [
  "Aguarde ser chamado pelo nome no painel e pelo aviso sonoro.",
  "Tenha em mãos documento com foto, Cartão SUS e encaminhamento.",
  "Prioridade: idosos 60+, gestantes, lactantes e pessoas com deficiência.",
  "Mantenha seu telefone atualizado na recepção.",
]
const RODAPE_MS = 9000

// Aviso animado "já pegou sua senha?", em tela cheia, quando ninguém está sendo chamado
const AVISO_SENHA_INTERVALO_MS = 5 * 60 * 1000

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
  return (c.tipo === "consulta" || c.tipo === "retorno") && c.chamado_por ? c.chamado_por : null
}

const ICONE_TIPO: Record<Chamada["tipo"], typeof Stethoscope> = {
  exame: FlaskConical,
  consulta: Stethoscope,
  retorno: CalendarClock,
  triagem: ClipboardCheck,
  senha: Ticket,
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
  if (c.tipo === "senha") {
    // "CP-007" é falado como "C P, zero, zero, sete"
    const digitos = ["zero", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove"]
    const [letras, numero] = c.paciente.split("-")
    const artigo = /^sala/i.test(c.consultorio || "") ? "à" : "ao"
    return `Senha ${letras.split("").join(" ")}, ${[...(numero || "")].map((d) => digitos[Number(d)]).join(", ")}. Compareça ${artigo} ${(c.consultorio || "guichê").toLowerCase()}.`
  }
  const nome = c.paciente.toLowerCase()
  if (c.tipo === "exame") {
    return `${nome}. Comparecer ao exame: ${(c.exame || "").replace(/•/g, ",").toLowerCase()}.`
  }
  if (c.tipo === "triagem") return `${nome}. Comparecer à sala de triagem.`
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
  const [telaCheia, setTelaCheia] = useState(false) // a chamada em anúncio ocupa a tela toda
  const [somBloqueado, setSomBloqueado] = useState(false)
  const [online, setOnline] = useState(false)
  const [agora, setAgora] = useState<Date | null>(null)
  const [flash, setFlash] = useState(0)
  const [mouseVisivel, setMouseVisivel] = useState(false)
  const [recado, setRecado] = useState(0)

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

  // ---------- Aviso da senha ----------
  const [avisoSenha, setAvisoSenha] = useState(0)
  useEffect(() => {
    let esconder: ReturnType<typeof setTimeout> | null = null
    const mostrar = () => {
      if (processando.current || timerImagem.current) return // nunca durante um anúncio nem enquanto a chamada está na tela
      setAvisoSenha(n => n + 1)
      if (esconder) clearTimeout(esconder)
      esconder = setTimeout(() => setAvisoSenha(0), AVISO_SENHA_DURACAO_MS)
    }
    // ?aviso=1 no endereço mostra na hora, para conferir
    const teste = new URLSearchParams(window.location.search).has("aviso") ? setTimeout(mostrar, 0) : null
    const t = setInterval(mostrar, AVISO_SENHA_INTERVALO_MS)
    return () => { clearInterval(t); if (teste) clearTimeout(teste); if (esconder) clearTimeout(esconder) }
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
    timerImagem.current = setTimeout(() => { setTelaCheia(false); irParaImagem() }, MOSTRAR_CHAMADA_MS)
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
        setTelaCheia(true)
        setAvisoSenha(0)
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
    // A verificação só começa depois da carga inicial: antes disso, chamadas antigas pareceriam novas e seriam anunciadas de novo
    let liberar = () => {}
    const pronto = new Promise<void>(resolve => { liberar = resolve })

    let falhouInicial = false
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
      if (!ativo) return
      if (error) { falhouInicial = true; return }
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
      await pronto
      const { data, error } = await supabase
        .from("chamadas")
        .select("id, tipo, paciente, exame, consultorio, chamado_por, created_at")
        .gte("created_at", startOfTodayISO())
        .order("created_at", { ascending: false })
        .limit(10)
      if (error || !ativo) return
      if (falhouInicial) {
        falhouInicial = false
        ;((data || []) as Chamada[]).forEach(c => vistos.current.add(c.id))
        return
      }
      ;((data || []) as Chamada[]).reverse().forEach(receber)
    }

    carregarInicial().finally(() => liberar())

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
    <div className={`fixed inset-0 z-50 h-screen grid grid-cols-12 grid-rows-[auto_minmax(0,3fr)_minmax(0,2fr)_auto] lg:grid-rows-[auto_minmax(0,1fr)_auto] gap-3 lg:gap-6 p-3 lg:p-6 bg-[#DCE6F5] text-[#0B1F4D] font-outfit overflow-hidden select-none ${mouseVisivel ? "cursor-default" : "cursor-none"}`}>
      {/* ================= Cabeçalho ================= */}
      <header className="col-span-12 relative flex items-center justify-between gap-3 h-[clamp(64px,10vh,96px)] px-3 lg:px-6 overflow-hidden rounded-3xl bg-[#0B1F4D] text-white">
        <div className="flex items-center gap-4 xl:gap-7 min-w-0">
          <div className="h-[clamp(44px,7vh,68px)] w-[clamp(44px,7vh,68px)] shrink-0 rounded-xl bg-white flex items-center justify-center">
            <img src="/images/hto-20nova.png" alt="HTO Caxias" className="h-[82%] w-[82%] object-contain" />
          </div>
          <div className="hidden md:block leading-none min-w-0">
            <h1 className="text-2xl xl:text-3xl font-black font-space tracking-tight truncate">Painel de Chamada</h1>
            <p className="hidden xl:block mt-1.5 text-base font-medium text-white/80">
              Hospital de Traumatologia e Ortopedia · Caxias
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 xl:gap-6 shrink-0">
          {somBloqueado && (
            <span className="flex items-center gap-2 h-11 px-3 lg:px-5 rounded-lg bg-amber-300 text-base font-bold text-[#0B1F4D]" title="Clique na tela para liberar o som">
              <VolumeX className="h-5 w-5" /> <span className="hidden sm:inline">Toque na tela p/ som</span><span className="sm:hidden">Sem som</span>
            </span>
          )}
          <span
            title={online ? "Conectado em tempo real" : "Reconectando..."}
            className={`flex items-center gap-2 h-11 px-3 lg:px-5 rounded-lg border-2 text-base font-bold ${online ? "border-emerald-400 text-white" : "border-amber-300 text-amber-100"}`}
          >
            <span className="relative flex h-3.5 w-3.5">
              {online && <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-70 animate-ping" />}
              <span className={`relative inline-flex h-3.5 w-3.5 rounded-full ${online ? "bg-emerald-400" : "bg-amber-300"}`} />
            </span>
            <span className="hidden sm:inline">{online ? "Ao vivo" : "Reconectando"}</span>
            <span className="sr-only sm:hidden">{online ? "Ao vivo" : "Reconectando"}</span>
          </span>
          {atual && (
            <button
              onClick={repetirAtual}
              title="Repetir anúncio"
              aria-label="Repetir anúncio"
              className="h-11 w-11 flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 border border-white/30 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <RotateCcw className="h-5 w-5" />
            </button>
          )}
          <div className="text-right">
            <p className="text-3xl lg:text-[clamp(1.875rem,5vh,3rem)] font-black font-space tabular-nums leading-none tracking-tight">
              {agora ? agora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "--:--"}
            </p>
            <p className="hidden lg:block mt-1.5 text-base font-medium text-white/85 first-letter:uppercase">
              {agora ? agora.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" }) : ""}
            </p>
          </div>
        </div>
      </header>

        {/* ================= Área principal ================= */}
        <section className={telaCheia && atual ? "fixed inset-0 z-30 overflow-hidden bg-white" : "col-span-12 lg:col-span-8 relative min-h-0 overflow-hidden rounded-3xl bg-white"}>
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
                <div key={indiceImagem} className="h-full bg-primary painel-progresso" style={{ animationDuration: `${rodizioMs}ms` }} />
              </div>
              <div className="absolute bottom-5 right-6 flex gap-2 rounded-full bg-black/70 px-3 py-2">
                {imagens.map((_, i) => (
                  <span key={i} className={`h-2 rounded-full transition-all duration-500 ${i === indiceVisivel ? "w-6 bg-white" : "w-2 bg-white/40"}`} />
                ))}
              </div>
            </>
          )}

          {atual && partesAtual ? (
            /* ----- Chamada em destaque ----- */
            <div key={flash} className="absolute inset-0 flex flex-col gap-[min(1.5rem,2vh)] p-4 lg:p-8 bg-white painel-flash [&>*:not([aria-hidden])]:relative">
              {telaCheia && <FundoGrafico forte />}
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <span className="flex items-center gap-3 h-12 px-5 rounded-xl bg-primary text-white text-2xl font-bold">
                  <BellRing className="h-6 w-6 painel-sino" /> Chamando
                </span>
                <span className="flex items-center gap-3 h-12 px-5 rounded-xl border-2 border-[#0B1F4D] text-[#0B1F4D] text-2xl font-bold">
                  <IconeTipo className="h-6 w-6" /> {TIPO_LABEL[atual.tipo]}
                </span>
                <span className="ml-auto flex items-center gap-2 text-xl lg:text-2xl font-semibold text-[#545B66] tabular-nums">
                  <Clock aria-hidden className="h-6 w-6" /> Chamado às {horaCurta(atual.created_at)}
                </span>
              </div>

              <div className={telaCheia ? "mt-auto min-h-0 flex items-center" : "flex-1 min-h-0 flex items-center"}>
                <h2 className={`w-full font-black font-space leading-[1.02] tracking-tight text-[#0B1F4D] break-words ${telaCheia ? "text-center text-[clamp(3rem,min(9vw,19vh),15rem)]" : "text-[clamp(2.5rem,min(6vw,13vh),8.5rem)]"}`}>
                  {atual.paciente}
                </h2>
              </div>

              <div className={`shrink-0 flex items-center gap-4 lg:gap-8 rounded-3xl bg-primary text-white shadow-xl shadow-primary/30 px-5 lg:px-8 ${telaCheia ? "mt-[3vh] mb-auto py-[4vh]" : "py-[min(1.5rem,2vh)]"}`}>
                {atual.tipo === "exame" ? (
                  <IconeTipo aria-hidden className="hidden sm:block h-16 w-16 shrink-0 text-white/80" />
                ) : (
                  <DoorOpen aria-hidden className="hidden sm:block h-16 w-16 shrink-0 text-white/80" />
                )}
                <div className="flex-1 min-w-0">
                  <span className={`block font-semibold text-white/85 ${telaCheia ? "text-[clamp(1.5rem,4vh,3rem)]" : "text-xl lg:text-2xl"}`}>
                    {atual.tipo === "triagem" || /^sala/i.test(atual.consultorio || "") ? "Dirija-se à" : atual.tipo === "exame" && !partesAtual.numero ? "Comparecer ao exame" : "Dirija-se ao"}
                  </span>
                  <span className={`block mt-1 font-black font-space leading-tight break-words ${telaCheia ? "text-[clamp(2.5rem,min(6vw,12vh),9rem)]" : "text-[clamp(1.75rem,min(3.6vw,8vh),4.5rem)]"}`}>
                    {partesAtual.numero ? partesAtual.rotulo : partesAtual.valor}
                  </span>
                  {medicoAtual && (
                    <span className="block mt-1 text-[clamp(1.1rem,1.6vw,1.9rem)] font-semibold text-white/85">Com {medicoAtual}</span>
                  )}
                </div>
                {partesAtual.numero && (
                  <span className="shrink-0 min-w-[1.4em] rounded-3xl bg-white text-primary px-4 py-2 text-center font-black font-space leading-none tabular-nums text-[clamp(3rem,min(9vw,18vh),11rem)]">
                    {partesAtual.valor}
                  </span>
                )}
              </div>
            </div>
          ) : !exibirImagem ? (
            /* ----- Sem chamada e sem imagem: boas-vindas (padrão) ----- */
            <div className="absolute inset-0 bg-white"><BoasVindasSus /></div>
          ) : null}

        </section>

        {/* ================= Últimas chamadas ================= */}
        <aside className="col-span-12 lg:col-span-4 relative min-h-0 flex flex-col overflow-hidden rounded-3xl bg-white">
          <div className="flex items-center gap-3 px-4 lg:px-5 py-[min(1rem,1.5vh)] shrink-0 border-b border-[#DCE6F5]">
            <History aria-hidden className="h-7 w-7 text-[#0B1F4D]" />
            <h3 className="text-2xl font-bold text-[#0B1F4D] whitespace-nowrap">Últimas chamadas</h3>
          </div>

          {historico.length === 0 ? (
            <p className="p-5 text-xl font-medium text-[#545B66]">Nenhuma chamada anterior</p>
          ) : (
            <ul className="flex-1 min-h-0 flex flex-col overflow-y-auto lg:grid lg:grid-rows-5 lg:overflow-hidden gap-2 p-2 lg:p-3">
              {historico.map(c => {
                const d = destinoPartes(c)
                const medico = medicoDe(c)
                const Icone = ICONE_TIPO[c.tipo]
                return (
                  <li key={c.id} className="shrink-0 py-2 lg:py-0 min-h-0 overflow-hidden flex items-center gap-3 rounded-3xl bg-brand-soft text-[#0B1F4D] px-3 lg:px-4">
                    <div className="min-w-0 flex-1">
                      <p className="text-[clamp(1rem,2.6vh,1.5rem)] font-black font-space leading-tight truncate">{c.paciente}</p>
                      <p className="flex items-center gap-2 text-base font-semibold text-[#1E3A8A] min-w-0">
                        <Icone aria-hidden className="h-4 w-4 shrink-0" />
                        <span className="truncate">{TIPO_LABEL[c.tipo]}{medico ? ` · Com ${medico}` : !d.numero && d.valor !== TIPO_LABEL[c.tipo] ? ` · ${d.valor}` : ""}</span>
                      </p>
                      <p className="text-sm font-semibold text-[#545B66] tabular-nums truncate">{horaCurta(c.created_at)} · {haQuantoTempo(c.created_at, agora)}</p>
                    </div>
                    {d.numero && (
                      <div className="text-center shrink-0 rounded-xl bg-brand-strong text-white px-3 py-1">
                        <p className="text-xs font-semibold text-white/80">{d.rotulo}</p>
                        <p className="text-[clamp(1.5rem,4.5vh,2.6rem)] font-black font-space leading-none tabular-nums">{d.valor}</p>
                      </div>
                    )}
                    {/* exame e triagem não têm número: mesmo selo, com o ícone */}
                    {!d.numero && (c.tipo === "exame" || c.tipo === "triagem" || c.tipo === "senha") && (
                      <div className="shrink-0 flex flex-col items-center rounded-xl bg-brand-strong text-white px-3 py-1 min-w-[6.5rem]">
                        <p className="text-xs font-semibold uppercase text-white/80">{TIPO_LABEL[c.tipo]}</p>
                        <Icone aria-hidden className="h-[clamp(1.5rem,4.5vh,2.6rem)] w-[clamp(1.5rem,4.5vh,2.6rem)]" />
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}

          {/* Aviso fixo para quem acabou de chegar */}
          <div className="shrink-0 m-2 lg:m-3 flex items-center gap-4 rounded-3xl bg-primary text-white p-4 lg:p-5">
            <span aria-hidden className="hidden sm:grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white text-primary">
              <Ticket className="h-7 w-7" />
            </span>
            <div className="min-w-0">
              <p className="font-black font-space leading-tight text-[clamp(1.25rem,3.2vh,2.25rem)]">Chegou agora? Já pegou sua senha?</p>
              <p className="mt-1 font-semibold leading-snug text-white/90 text-[clamp(1rem,2.2vh,1.5rem)]">Se não, dirija-se ao guichê ao lado da porta de vidro e retire a sua senha.</p>
            </div>
          </div>
        </aside>

      {avisoSenha > 0 && <AvisoSenha key={avisoSenha} />}

      {/* ================= Rodapé com recados ================= */}
      <footer className="col-span-12 relative h-[clamp(40px,6vh,56px)] flex items-center gap-4 xl:gap-6 px-3 lg:px-6 rounded-3xl bg-[#0B1F4D] text-white overflow-hidden">
        <span className="hidden sm:flex items-center gap-2.5 h-8 px-3 rounded-lg bg-white/10 text-base font-bold shrink-0">
          <Info className="h-4 w-4" /> Informações
        </span>
        <p key={recado} className="min-w-0 text-base lg:text-xl font-semibold truncate painel-recado">{RECADOS[recado % RECADOS.length]}</p>
        <p className="hidden xl:block ml-auto shrink-0 text-sm font-medium text-white/70">Desenvolvido por <span className="font-bold text-white/90">Guilherme Santos</span> · Avero Agency</p>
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
        @keyframes painelPulso { 0%, 100% { opacity: 0.5; } 50% { opacity: 1; } }
        .painel-pulso { animation: painelPulso 2s ease-in-out infinite; }
      `}</style>
    </div>
  )
}
