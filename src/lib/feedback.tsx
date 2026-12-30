"use client"

// Feedback visual do sistema: substitui alert() e confirm() do navegador.
//   avisar("Salvo com sucesso!")                 -> aviso no canto da tela (o tom é deduzido do texto)
//   avisar("Falha ao salvar", "erro")            -> tom explícito
//   if (!(await confirmar("Excluir este item?"))) return
// O <FeedbackHost /> fica montado no layout raiz e desenha os dois.

import { useEffect, useRef, useState } from "react"
import * as AlertDialogPrimitive from "@radix-ui/react-alert-dialog"
import { toast, Toaster } from "sonner"
import { AlertTriangle, CheckCircle2, Info, Trash2, X, XCircle } from "lucide-react"
import { cn } from "@/lib/utils"

export type TomAviso = "sucesso" | "erro" | "aviso" | "info"

const ERRO = /\b(erro|falha|falhou|n[aã]o foi poss[ií]vel|n[aã]o foi encontrad|inv[aá]lid|negad)/i
const ATENCAO = /\b(preencha|selecione|informe|obrigat[oó]ri|j[aá] existe|j[aá] (est[aá]|possui|tem)|aten[cç][aã]o|limite|esgotad|sem vagas|n[aã]o h[aá]|apenas|somente|m[aá]ximo|m[ií]nimo|aguarde)/i
const SUCESSO = /\b(sucesso|salv[oa]s?|atualizad|cadastrad|registrad|removid|exclu[ií]d|confirmad|enviad|import|copiad|conclu[ií]d|criad|adicionad|realizad)/i

function deduzirTom(texto: string): TomAviso {
  if (ERRO.test(texto)) return "erro"
  if (ATENCAO.test(texto)) return "aviso"
  if (SUCESSO.test(texto)) return "sucesso"
  return "info"
}

const ESTILO: Record<TomAviso, { titulo: string; icone: React.ElementType; cor: string; fundo: string; barra: string }> = {
  sucesso: { titulo: "Tudo certo", icone: CheckCircle2, cor: "text-emerald-600", fundo: "bg-emerald-50", barra: "bg-emerald-500" },
  erro: { titulo: "Algo deu errado", icone: XCircle, cor: "text-red-600", fundo: "bg-red-50", barra: "bg-red-500" },
  aviso: { titulo: "Atenção", icone: AlertTriangle, cor: "text-amber-600", fundo: "bg-amber-50", barra: "bg-amber-500" },
  info: { titulo: "Aviso", icone: Info, cor: "text-sky-600", fundo: "bg-sky-50", barra: "bg-sky-500" },
}

const DURACAO: Record<TomAviso, number> = { sucesso: 3500, info: 4500, aviso: 6000, erro: 7000 }

export function avisar(mensagem: unknown, tom?: TomAviso) {
  const texto = mensagem instanceof Error ? mensagem.message : String(mensagem ?? "")
  const t = tom ?? deduzirTom(texto)
  const e = ESTILO[t]
  const Icone = e.icone
  const duracao = DURACAO[t]
  toast.custom(
    (id) => (
      <div
        role={t === "erro" ? "alert" : "status"}
        className="group relative w-[360px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl bg-white border border-slate-200/80 shadow-[0_12px_40px_-8px_rgba(15,23,42,0.25)] pl-4 pr-10 py-3.5 flex items-start gap-3"
      >
        <div className={cn("h-9 w-9 shrink-0 rounded-xl grid place-items-center", e.fundo)}>
          <Icone className={cn("h-5 w-5", e.cor)} />
        </div>
        <div className="min-w-0 flex-1 pt-0.5">
          <p className="text-sm font-bold text-slate-900 leading-tight">{e.titulo}</p>
          <p className="text-[13px] text-slate-600 leading-snug mt-0.5 whitespace-pre-line break-words">{texto}</p>
        </div>
        <button
          onClick={() => toast.dismiss(id)}
          aria-label="Fechar aviso"
          className="absolute top-2.5 right-2.5 p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
        >
          <X className="h-4 w-4" />
        </button>
        <span
          className={cn("absolute left-0 bottom-0 h-[3px] origin-left feedback-barra", e.barra)}
          style={{ animationDuration: `${duracao}ms` }}
        />
      </div>
    ),
    { duration: duracao },
  )
}

// ---------- Confirmação ----------

export type OpcoesConfirmar = {
  titulo?: string
  mensagem: string
  confirmarTexto?: string
  cancelarTexto?: string
  perigo?: boolean
}

type Pedido = OpcoesConfirmar & { resolver: (ok: boolean) => void; origem: HTMLElement | null }

let ouvinte: ((p: Pedido) => void) | null = null

export function confirmar(opcoes: string | OpcoesConfirmar): Promise<boolean> {
  const o = typeof opcoes === "string" ? { mensagem: opcoes } : opcoes
  // Sem o host montado (não deve acontecer), cai no confirm do navegador
  if (!ouvinte) return Promise.resolve(typeof window !== "undefined" && window.confirm(o.mensagem))
  const origem = document.activeElement as HTMLElement | null
  return new Promise((resolver) => ouvinte!({ ...o, resolver, origem }))
}

function rotulos(o: OpcoesConfirmar) {
  const m = o.mensagem
  const perigo = o.perigo ?? /\b(excluir|remover|apagar|cancelar|deletar|desfazer)/i.test(m)
  const verbo =
    /\bexcluir/i.test(m) ? "Excluir" :
    /\bremover/i.test(m) ? "Remover" :
    /\bapagar/i.test(m) ? "Apagar" :
    /\bcancelar/i.test(m) ? "Sim, cancelar" :
    "Confirmar"
  return {
    perigo,
    titulo: o.titulo ?? (perigo ? "Tem certeza?" : "Confirmar ação"),
    confirmarTexto: o.confirmarTexto ?? verbo,
    cancelarTexto: o.cancelarTexto ?? "Voltar",
    irreversivel: /n[aã]o pode ser desfeita/i.test(m),
  }
}

// Sobre o AlertDialog do Radix: empilha corretamente sobre Dialog e Sheet, prende o foco e o devolve ao fechar.
// Enter e espaço acionam apenas o botão focado; Esc cancela.
function DialogoConfirmar({ pedido, fechar }: { pedido: Pedido; fechar: (ok: boolean) => void }) {
  const r = rotulos(pedido)
  const voltar = useRef<HTMLButtonElement>(null)
  const confirma = useRef<HTMLButtonElement>(null)
  const Icone = r.perigo ? Trash2 : Info

  return (
    <AlertDialogPrimitive.Root open onOpenChange={(aberto) => { if (!aberto) fechar(false) }}>
      <AlertDialogPrimitive.Portal>
        <AlertDialogPrimitive.Overlay className="fixed inset-0 z-[200] bg-slate-900/40 backdrop-blur-[3px] animate-in fade-in duration-200" />
        <AlertDialogPrimitive.Content
          onOpenAutoFocus={(e) => { e.preventDefault(); (r.perigo ? voltar : confirma).current?.focus() }}
          onCloseAutoFocus={(e) => { e.preventDefault(); if (pedido.origem?.isConnected) pedido.origem.focus() }}
          className="fixed left-1/2 top-1/2 z-[201] w-[calc(100%-2rem)] max-w-[420px] max-h-[calc(100dvh-2rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-3xl bg-white shadow-[0_24px_80px_-12px_rgba(15,23,42,0.45)] p-6 animate-in fade-in zoom-in-95 duration-200"
        >
          <div className={cn("h-12 w-12 rounded-2xl grid place-items-center mb-4", r.perigo ? "bg-red-50" : "bg-primary/10")}>
            <Icone aria-hidden className={cn("h-6 w-6", r.perigo ? "text-red-600" : "text-primary")} />
          </div>
          <AlertDialogPrimitive.Title className="text-lg font-bold text-slate-900">{r.titulo}</AlertDialogPrimitive.Title>
          <AlertDialogPrimitive.Description className="text-sm text-slate-600 mt-1.5 leading-relaxed whitespace-pre-line">{pedido.mensagem}</AlertDialogPrimitive.Description>
          {r.irreversivel && (
            <p className="mt-3 text-xs font-semibold text-red-700 bg-red-50 rounded-xl px-3 py-2">Esta ação não pode ser desfeita.</p>
          )}
          <div className="mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <button
              ref={voltar}
              type="button"
              onClick={() => fechar(false)}
              className="h-11 px-5 rounded-xl text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              {r.cancelarTexto}
            </button>
            <button
              ref={confirma}
              type="button"
              onClick={() => fechar(true)}
              className={cn(
                "h-11 px-5 rounded-xl text-sm font-semibold text-white shadow-sm transition-all active:scale-[0.98] outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                r.perigo ? "bg-red-600 hover:bg-red-700 shadow-red-600/20" : "bg-primary hover:opacity-90 shadow-primary/20",
              )}
            >
              {r.confirmarTexto}
            </button>
          </div>
        </AlertDialogPrimitive.Content>
      </AlertDialogPrimitive.Portal>
    </AlertDialogPrimitive.Root>
  )
}

export function FeedbackHost() {
  const [fila, setFila] = useState<Pedido[]>([])

  useEffect(() => {
    ouvinte = (p) => setFila((f) => [...f, p])
    return () => { ouvinte = null }
  }, [])

  const atual = fila[0]
  const fechar = (ok: boolean) => {
    if (!atual) return
    atual.resolver(ok)
    setFila((f) => f.slice(1))
  }

  return (
    <>
      <Toaster position="top-right" gap={10} offset={20} visibleToasts={4} toastOptions={{ unstyled: true }} />
      {atual && <DialogoConfirmar key={fila.length} pedido={atual} fechar={fechar} />}
    </>
  )
}
