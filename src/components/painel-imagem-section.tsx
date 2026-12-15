"use client"

import type React from "react"
import { useEffect, useMemo, useRef, useState } from "react"
import { createBrowserClient } from "@supabase/ssr"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { MonitorPlay, Upload, Trash2, Loader2, ImageIcon, ExternalLink, Crop, X, Maximize, Plus, Timer } from "lucide-react"

// Imagens exibidas em rodízio no Painel de Chamada (/painel) quando não há chamada na tela.
// Cada imagem fica na tabela settings numa chave própria ("painel_imagem:<data>"), como data URL.
// A chave antiga "painel_imagem" (de quando só havia uma imagem) continua valendo.
// O tempo de cada imagem fica na chave "painel_rodizio" (segundos).
// Ao enviar, o admin recorta a parte da imagem que quer mostrar.

import { PAINEL_IMAGEM_PREFIXO, PAINEL_RODIZIO_KEY, PAINEL_RODIZIO_PADRAO } from "@/lib/painel-imagens"
import { avisar, confirmar } from "@/lib/feedback"
const MAX_LADO = 1920
const MAX_ARQUIVO_MB = 15
const MIN_RECORTE = 0.05 // 5% da imagem

// Recorte em frações (0 a 1) da imagem original
type Recorte = { x: number; y: number; w: number; h: number }
type Arraste = { modo: "mover" | "nw" | "ne" | "sw" | "se"; inicioX: number; inicioY: number; original: Recorte }

const limitar = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

// Recorta e reduz para no máximo 1920px no maior lado, em WebP.
function gerarImagem(img: HTMLImageElement, r: Recorte): string {
  const sx = r.x * img.naturalWidth
  const sy = r.y * img.naturalHeight
  const sw = r.w * img.naturalWidth
  const sh = r.h * img.naturalHeight
  const escala = Math.min(1, MAX_LADO / Math.max(sw, sh))
  const canvas = document.createElement("canvas")
  canvas.width = Math.round(sw * escala)
  canvas.height = Math.round(sh * escala)
  const ctx = canvas.getContext("2d")!
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height)
  const webp = canvas.toDataURL("image/webp", 0.88)
  return webp.startsWith("data:image/webp") ? webp : canvas.toDataURL("image/jpeg", 0.88)
}

function Recortador({ src, onCancelar, onConfirmar, salvando }: {
  src: string
  onCancelar: () => void
  onConfirmar: (img: HTMLImageElement, r: Recorte) => void
  salvando: boolean
}) {
  const [recorte, setRecorte] = useState<Recorte>({ x: 0.05, y: 0.05, w: 0.9, h: 0.9 })
  const areaRef = useRef<HTMLDivElement>(null)
  const imgRef = useRef<HTMLImageElement>(null)
  const arraste = useRef<Arraste | null>(null)

  function iniciar(modo: Arraste["modo"], e: React.PointerEvent) {
    e.preventDefault()
    e.stopPropagation()
    ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
    arraste.current = { modo, inicioX: e.clientX, inicioY: e.clientY, original: recorte }
  }

  function mover(e: React.PointerEvent) {
    const a = arraste.current
    const area = areaRef.current
    if (!a || !area) return
    const rect = area.getBoundingClientRect()
    const dx = (e.clientX - a.inicioX) / rect.width
    const dy = (e.clientY - a.inicioY) / rect.height
    const o = a.original
    let { x, y, w, h } = o

    if (a.modo === "mover") {
      x = limitar(o.x + dx, 0, 1 - o.w)
      y = limitar(o.y + dy, 0, 1 - o.h)
    } else {
      let esq = o.x, dir = o.x + o.w, topo = o.y, base = o.y + o.h
      if (a.modo.includes("w")) esq = limitar(o.x + dx, 0, dir - MIN_RECORTE)
      if (a.modo.includes("e")) dir = limitar(dir + dx, esq + MIN_RECORTE, 1)
      if (a.modo.includes("n")) topo = limitar(o.y + dy, 0, base - MIN_RECORTE)
      if (a.modo.includes("s")) base = limitar(base + dy, topo + MIN_RECORTE, 1)
      x = esq; y = topo; w = dir - esq; h = base - topo
    }
    setRecorte({ x, y, w, h })
  }

  function soltar() {
    arraste.current = null
  }

  const pct = (v: number) => `${v * 100}%`
  const alca = "absolute h-4 w-4 rounded-sm bg-white border-2 border-teal-500 shadow"

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Arraste o quadro para escolher a parte da imagem que vai aparecer no painel. Use os cantos para ajustar o tamanho.
      </p>
      <div
        ref={areaRef}
        className="relative inline-block max-w-full overflow-hidden rounded-lg select-none touch-none"
        onPointerMove={mover}
        onPointerUp={soltar}
        onPointerCancel={soltar}
      >
        <img ref={imgRef} src={src} alt="Imagem para recortar" className="block max-h-[60vh] max-w-full" draggable={false} />
        {/* Escurece fora do recorte */}
        <div
          className="absolute border-2 border-teal-400 cursor-move"
          style={{
            left: pct(recorte.x), top: pct(recorte.y), width: pct(recorte.w), height: pct(recorte.h),
            boxShadow: "0 0 0 9999px rgba(2, 6, 23, 0.6)",
          }}
          onPointerDown={e => iniciar("mover", e)}
        >
          <span className={`${alca} -left-2 -top-2 cursor-nwse-resize`} onPointerDown={e => iniciar("nw", e)} />
          <span className={`${alca} -right-2 -top-2 cursor-nesw-resize`} onPointerDown={e => iniciar("ne", e)} />
          <span className={`${alca} -left-2 -bottom-2 cursor-nesw-resize`} onPointerDown={e => iniciar("sw", e)} />
          <span className={`${alca} -right-2 -bottom-2 cursor-nwse-resize`} onPointerDown={e => iniciar("se", e)} />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => imgRef.current && onConfirmar(imgRef.current, recorte)} disabled={salvando} className="gap-2">
          {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Crop className="h-4 w-4" />}
          Usar esta parte
        </Button>
        <Button variant="outline" onClick={() => setRecorte({ x: 0, y: 0, w: 1, h: 1 })} disabled={salvando} className="gap-2">
          <Maximize className="h-4 w-4" />
          Imagem inteira
        </Button>
        <Button variant="ghost" onClick={onCancelar} disabled={salvando} className="gap-2">
          <X className="h-4 w-4" />
          Cancelar
        </Button>
      </div>
    </div>
  )
}

export function PainelImagemSection() {
  const supabase = useMemo(
    () => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!),
    []
  )
  const [imagens, setImagens] = useState<{ key: string; src: string }[]>([])
  const [segundos, setSegundos] = useState(PAINEL_RODIZIO_PADRAO)
  const [paraRecortar, setParaRecortar] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    Promise.all([
      supabase.from("settings").select("key, value").like("key", `${PAINEL_IMAGEM_PREFIXO}%`).not("value", "is", null).order("key"),
      supabase.from("settings").select("value").eq("key", PAINEL_RODIZIO_KEY).maybeSingle(),
    ]).then(([{ data }, { data: rod }]) => {
      setImagens((data || []).filter((d: any) => d.value).map((d: any) => ({ key: d.key, src: d.value })))
      const n = parseInt(rod?.value || "")
      if (n > 0) setSegundos(n)
      setCarregando(false)
    })
  }, [supabase])

  useEffect(() => () => { if (paraRecortar) URL.revokeObjectURL(paraRecortar) }, [paraRecortar])

  async function gravar(key: string, valor: string | null) {
    setSalvando(true)
    const { error } = await supabase
      .from("settings")
      .upsert({ key, value: valor, updated_at: new Date().toISOString() }, { onConflict: "key" })
    setSalvando(false)
    if (error) {
      console.error(error)
      avisar("Erro ao salvar no painel.")
      return false
    }
    return true
  }

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (inputRef.current) inputRef.current.value = ""
    if (!file) return
    if (!file.type.startsWith("image/")) {
      avisar("Selecione um arquivo de imagem (JPG, PNG ou WebP).")
      return
    }
    if (file.size > MAX_ARQUIVO_MB * 1024 * 1024) {
      avisar(`A imagem deve ter no máximo ${MAX_ARQUIVO_MB}MB.`)
      return
    }
    setParaRecortar(URL.createObjectURL(file))
  }

  async function confirmarRecorte(img: HTMLImageElement, r: Recorte) {
    try {
      const dataUrl = gerarImagem(img, r)
      const key = `${PAINEL_IMAGEM_PREFIXO}:${new Date().toISOString()}`
      if (await gravar(key, dataUrl)) {
        setImagens(prev => [...prev, { key, src: dataUrl }])
        setParaRecortar(null)
      }
    } catch {
      avisar("Não foi possível recortar a imagem.")
    }
  }

  async function remover(key: string) {
    if (!(await confirmar("Remover esta imagem do painel?"))) return
    if (await gravar(key, null)) setImagens(prev => prev.filter(i => i.key !== key))
  }

  async function mudarTempo(n: number) {
    const antes = segundos
    setSegundos(n)
    if (!(await gravar(PAINEL_RODIZIO_KEY, String(n)))) setSegundos(antes)
  }

  return (
    <Card className="border-border/50 shadow-premium">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MonitorPlay className="h-5 w-5 text-primary" />
          Imagens do Painel de Chamada
        </CardTitle>
        <CardDescription>
          Aparecem na TV quando não há chamada na tela. Com mais de uma, elas se revezam. Ao enviar, você escolhe a parte da imagem que vai aparecer.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {paraRecortar ? (
          <Recortador
            src={paraRecortar}
            salvando={salvando}
            onCancelar={() => setParaRecortar(null)}
            onConfirmar={confirmarRecorte}
          />
        ) : (
          <>
            {carregando ? (
              <div className="aspect-video w-full max-w-xl rounded-xl border border-border/50 bg-slate-950 flex items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-slate-500" />
              </div>
            ) : imagens.length === 0 ? (
              <div className="aspect-video w-full max-w-xl rounded-xl border border-border/50 bg-slate-950 flex flex-col items-center justify-center gap-2 text-slate-500">
                <ImageIcon className="h-10 w-10" />
                <span className="text-sm font-medium">Nenhuma imagem configurada</span>
                <span className="text-xs">Sem imagem, o painel continua mostrando a última chamada.</span>
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {imagens.map((im, i) => (
                  <div key={im.key} className="group relative aspect-video rounded-xl border border-border/50 bg-slate-950 overflow-hidden">
                    <img src={im.src} alt={`Imagem ${i + 1} do painel`} className="h-full w-full object-contain" />
                    <span className="absolute left-2 top-2 rounded-md bg-black/60 px-2 py-0.5 text-[10px] font-bold text-white">{i + 1}</span>
                    <button
                      onClick={() => remover(im.key)}
                      disabled={salvando}
                      title="Remover imagem"
                      className="absolute right-2 top-2 h-8 w-8 flex items-center justify-center rounded-lg bg-black/60 text-white hover:bg-red-600 transition-colors"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <input ref={inputRef} type="file" accept="image/*" onChange={handleFile} className="hidden" />
              <Button onClick={() => inputRef.current?.click()} disabled={salvando || carregando} className="gap-2">
                {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : imagens.length ? <Plus className="h-4 w-4" /> : <Upload className="h-4 w-4" />}
                {imagens.length ? "Adicionar imagem" : "Enviar imagem"}
              </Button>
              {imagens.length > 1 && (
                <label className="flex items-center gap-2 h-10 px-3 rounded-md border border-border/60 text-sm">
                  <Timer className="h-4 w-4 text-muted-foreground" />
                  Trocar a cada
                  <select
                    value={segundos}
                    onChange={e => mudarTempo(parseInt(e.target.value))}
                    disabled={salvando}
                    className="bg-transparent font-semibold outline-none"
                  >
                    {[10, 15, 20, 30, 45, 60].map(n => <option key={n} value={n}>{n} segundos</option>)}
                  </select>
                </label>
              )}
              <Button variant="ghost" onClick={() => window.open("/painel", "painel-chamada")} className="gap-2">
                <ExternalLink className="h-4 w-4" />
                Abrir painel
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              O painel aberto na TV atualiza as imagens sozinho em até 1 minuto.
            </p>
          </>
        )}
      </CardContent>
    </Card>
  )
}
