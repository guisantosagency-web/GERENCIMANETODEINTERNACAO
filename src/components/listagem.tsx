"use client"

/**
 * Listagem padrão do sistema: tabela com cabeçalho fixo que vira cartões em espaços estreitos.
 * Só apresentação e estado de UI: nada aqui consulta ou grava dados.
 *
 * O corte é pela largura do contêiner (não da tela), então continua legível ao lado de um PainelLateral.
 */
import { useCallback, useEffect, useRef, useState } from "react"
import { AlertTriangle, ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown, Loader2, RefreshCw, type LucideIcon } from "lucide-react"
import { EstadoVazio, ICONES } from "@/components/pagina"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

const FOCO = "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"

// ---------- Tipos ----------

export type TomStatus = "sucesso" | "atencao" | "perigo" | "info" | "neutro" | "marca"

export type Status = { rotulo: string; tom: TomStatus }

export type Ordem = { coluna: string; direcao: "asc" | "desc" }

export type Coluna<T> = {
  id: string
  titulo: string
  celula: (item: T) => React.ReactNode
  /** Torna o cabeçalho ordenável. No modo local, ordena pelo valor devolvido. */
  valor?: (item: T) => string | number | null | undefined
  /** Ordenável pelo servidor (use com `onOrdenar`), sem `valor`. */
  ordenavel?: boolean
  /** 1 = sempre coluna; 2 e 3 descem para baixo do nome quando falta largura (nos cartões aparecem todas). */
  prioridade?: 1 | 2 | 3
  alinhar?: "direita"
  className?: string
}

export type AcaoLinha = {
  /** Vira tooltip e aria-label. */
  rotulo: string
  icon: LucideIcon
  onClick: () => void
  perigo?: boolean
  ocupado?: boolean
  desabilitado?: boolean
}

export type VazioListagem = {
  titulo: string
  dica?: React.ReactNode
  icon?: LucideIcon
  /** Filtros ativos, mostrados como etiquetas (ex.: ["Março/2026", "Busca: maria"]). */
  filtros?: string[]
  acao?: { rotulo: string; onClick: () => void; icon?: LucideIcon }
}

export type ListagemProps<T> = {
  /** Nome acessível da tabela. */
  rotulo: string
  itens: T[]
  chave: (item: T) => string
  /** Texto principal da linha; gera também o avatar de iniciais. */
  nome: (item: T) => string
  /** Metadados secundários abaixo do nome. */
  meta?: (item: T) => React.ReactNode
  tituloNome?: string
  /** Permite ordenar pela coluna do nome (id "nome"). */
  ordenarPorNome?: boolean
  colunas?: Coluna<T>[]
  status?: (item: T) => Status | null | undefined
  acoes?: (item: T) => AcaoLinha[]
  /** Conteúdo livre junto às ações (ex.: um modal com gatilho próprio). */
  acoesExtras?: (item: T) => React.ReactNode

  onAbrir?: (item: T) => void
  selecionado?: string | null
  /** Id(s) recém-criados ou alterados. Ver `useDestaque`. */
  destaque?: string | string[] | null

  carregando?: boolean
  atualizando?: boolean
  erro?: boolean | string | null
  onTentarNovamente?: () => void
  vazio?: VazioListagem

  /** Controlado (servidor). Sem `onOrdenar`, a ordenação é local. */
  ordem?: Ordem | null
  onOrdenar?: (ordem: Ordem) => void
  ordemInicial?: Ordem

  /** Paginação local: passe todos os itens e o tamanho da página. */
  porPagina?: number
  /** Ao mudar (ex.: busca + filtros), a paginação local volta à página 1. */
  chaveFiltro?: string
  /** Paginação no servidor: `itens` já é a página atual; `pagina` começa em 1. */
  paginacao?: { pagina: number; porPagina: number; total: number; onPagina: (pagina: number) => void }
  /** Alternativa à paginação. */
  carregarMais?: { total: number; onCarregarMais: () => void; carregando?: boolean }

  /** Altura máxima da área rolável na tabela (mantém o cabeçalho fixo). `null` desliga. */
  alturaMaxima?: string | null
  /** Sempre em linhas simples (sem cabeçalho de tabela nem ordenar), para listas lado a lado. */
  lista?: boolean
  className?: string
}

// ---------- Peças reutilizáveis ----------

const TONS: Record<TomStatus, { caixa: string; ponto: string }> = {
  sucesso: { caixa: "border-emerald-200 bg-emerald-50 text-emerald-800", ponto: "bg-emerald-500" },
  atencao: { caixa: "border-amber-200 bg-amber-50 text-amber-800", ponto: "bg-amber-500" },
  perigo: { caixa: "border-red-200 bg-red-50 text-red-800", ponto: "bg-red-600" },
  info: { caixa: "border-sky-200 bg-sky-50 text-sky-800", ponto: "bg-sky-500" },
  neutro: { caixa: "border-border bg-muted text-secondary-foreground", ponto: "bg-slate-500" },
  marca: { caixa: "border-primary/20 bg-brand-soft text-brand-strong", ponto: "bg-primary" },
}

export function SeloStatus({ rotulo, tom, className }: Status & { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium", TONS[tom].caixa, className)}>
      <span aria-hidden className={cn("h-1.5 w-1.5 shrink-0 rounded-full", TONS[tom].ponto)} />
      {rotulo}
    </span>
  )
}

export function AvatarIniciais({ nome, className }: { nome: string; className?: string }) {
  const partes = (nome || "").trim().split(/\s+/).filter(Boolean)
  const iniciais = ((partes[0]?.[0] ?? "?") + (partes.length > 1 ? partes[partes.length - 1][0] : "")).toUpperCase()
  return (
    <span aria-hidden className={cn("h-10 w-10 shrink-0 grid place-items-center rounded-full bg-brand-soft text-sm font-semibold text-brand-strong", className)}>
      {iniciais}
    </span>
  )
}

/** Botão com estado ocupado: spinner + texto, sem permitir clique duplo. */
export function BotaoOcupado({ ocupado, textoOcupado = "Salvando...", disabled, children, ...props }: React.ComponentProps<typeof Button> & { ocupado: boolean; textoOcupado?: string }) {
  return (
    <Button {...props} disabled={disabled || ocupado} aria-busy={ocupado}>
      {ocupado ? <><Loader2 aria-hidden className="h-4 w-4 animate-spin" />{textoOcupado}</> : children}
    </Button>
  )
}

/** Marca temporariamente a linha recém-criada ou alterada: `destacar(id)`. */
export function useDestaque(duracao = 5000) {
  const [destaque, setDestaque] = useState<string | null>(null)
  const relogio = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const destacar = useCallback((id: string | number) => {
    clearTimeout(relogio.current)
    setDestaque(String(id))
    relogio.current = setTimeout(() => setDestaque(null), duracao)
  }, [duracao])
  useEffect(() => () => clearTimeout(relogio.current), [])
  return [destaque, destacar] as const
}

// ---------- Listagem ----------

const PRIORIDADE = {
  1: "@2xl:table-cell",
  2: "@2xl:hidden @4xl:table-cell",
  3: "@2xl:hidden @6xl:table-cell",
} as const

const CABECALHO = "sticky top-0 z-10 border-b bg-muted px-4 py-2.5 text-left text-xs font-semibold text-muted-foreground whitespace-nowrap"
const CELULA = "min-w-0 @2xl:px-4 @2xl:py-3 @2xl:align-middle"
const numero = (n: number) => n.toLocaleString("pt-BR")

function comparar(a: string | number | null | undefined, b: string | number | null | undefined, sinal: number) {
  const vazioA = a === null || a === undefined || a === ""
  const vazioB = b === null || b === undefined || b === ""
  if (vazioA || vazioB) return Number(vazioA) - Number(vazioB) // vazios sempre no fim
  if (typeof a === "number" && typeof b === "number") return (a - b) * sinal
  return String(a).localeCompare(String(b), "pt-BR", { numeric: true, sensitivity: "base" }) * sinal
}

export function Listagem<T>({
  rotulo, itens, chave, nome, meta, tituloNome = "Paciente", ordenarPorNome, colunas = [], status, acoes, acoesExtras,
  onAbrir, selecionado, destaque, carregando, atualizando, erro, onTentarNovamente, vazio,
  ordem: ordemControlada, onOrdenar, ordemInicial, porPagina, chaveFiltro, paginacao, carregarMais,
  alturaMaxima = "70vh", className, lista,
}: ListagemProps<T>) {
  const [ordemLocal, setOrdemLocal] = useState<Ordem | null>(ordemInicial ?? null)
  const ordem = onOrdenar ? ordemControlada ?? null : ordemLocal
  const areaRef = useRef<HTMLDivElement>(null)

  // ----- ordenação e paginação -----
  let ordenados = itens
  if (!onOrdenar && ordem) {
    const valor = ordem.coluna === "nome" ? nome : colunas.find((c) => c.id === ordem.coluna)?.valor
    if (valor) ordenados = [...itens].sort((a, b) => comparar(valor(a), valor(b), ordem.direcao === "asc" ? 1 : -1))
  }

  const local = !paginacao && !carregarMais && !!porPagina
  const [paginaLocal, setPaginaLocal] = useState(1)
  const [filtroAnterior, setFiltroAnterior] = useState(chaveFiltro)
  if (filtroAnterior !== chaveFiltro) {
    setFiltroAnterior(chaveFiltro)
    setPaginaLocal(1)
  }

  const tamanho = paginacao?.porPagina ?? porPagina ?? 0
  const total = paginacao?.total ?? carregarMais?.total ?? itens.length
  const paginas = tamanho ? Math.max(1, Math.ceil(total / tamanho)) : 1
  const pagina = Math.min(paginacao?.pagina ?? paginaLocal, paginas)
  const visiveis = local ? ordenados.slice((pagina - 1) * tamanho, pagina * tamanho) : ordenados
  const inicio = local || paginacao ? (pagina - 1) * tamanho : 0

  const irPara = (p: number) => {
    const destino = Math.max(1, Math.min(p, paginas))
    if (paginacao) paginacao.onPagina(destino)
    else setPaginaLocal(destino)
    areaRef.current?.scrollTo({ top: 0 })
  }

  // ----- destaque: leva à página e à linha do item recém-criado/alterado -----
  const destacados = destaque == null ? [] : Array.isArray(destaque) ? destaque : [destaque]
  const alvo = destacados[0]
  const posicao = alvo === undefined ? -1 : ordenados.findIndex((i) => chave(i) === alvo)
  const alvoTratado = useRef<string | null>(null)
  useEffect(() => {
    if (alvo === undefined) { alvoTratado.current = null; return }
    if (posicao < 0 || alvoTratado.current === alvo) return
    if (local) {
      const p = Math.floor(posicao / tamanho) + 1
      if (p !== pagina) { setPaginaLocal(p); return }
    }
    alvoTratado.current = alvo
    areaRef.current?.querySelector("[data-destaque]")?.scrollIntoView({ block: "nearest" })
  }, [alvo, posicao, local, tamanho, pagina])

  const alternarOrdem = (coluna: string) => {
    const nova: Ordem = { coluna, direcao: ordem?.coluna === coluna && ordem.direcao === "asc" ? "desc" : "asc" }
    if (onOrdenar) onOrdenar(nova)
    else { setOrdemLocal(nova); setPaginaLocal(1) }
  }

  const ordenaveis = [
    ...(ordenarPorNome ? [{ id: "nome", titulo: tituloNome }] : []),
    ...colunas.filter((c) => c.valor || c.ordenavel),
  ]
  const temAcoes = !!(acoes || acoesExtras)
  const recolhidas = colunas.filter((c) => (c.prioridade ?? 1) > 1)
  const semItens = itens.length === 0
  // Só nome e ações: no cartão, os botões ficam na mesma linha do nome
  const enxuta = temAcoes && colunas.length === 0 && !status
  const esqueleto = !!carregando && semItens
  const ocupada = !esqueleto && !!(atualizando || carregando)
  const mensagemErro = typeof erro === "string" ? erro : "Verifique a conexão e tente novamente."

  const caixa = cn("relative min-w-0 overflow-hidden rounded-3xl border border-border/60 bg-card", !lista && "@container", className)

  if (erro && semItens && !carregando) {
    return (
      <div role="alert" className={caixa}>
        <EstadoVazio icon={AlertTriangle} titulo="Não foi possível carregar a lista" dica={mensagemErro} className="border-0 shadow-none">
          {onTentarNovamente && <Button onClick={onTentarNovamente} className="h-10 rounded-lg"><RefreshCw aria-hidden /> Tentar de novo</Button>}
        </EstadoVazio>
      </div>
    )
  }

  if (!esqueleto && semItens) {
    const IconeAcao = vazio?.acao?.icon
    return (
      <div role="status" aria-busy={ocupada} className={caixa}>
        {ocupada && <Progresso />}
        <EstadoVazio icon={vazio?.icon ?? ICONES.buscar} titulo={vazio?.titulo ?? "Nenhum registro encontrado"} dica={vazio?.dica} className="border-0 shadow-none">
          {!!vazio?.filtros?.length && (
            <ul aria-label="Filtros ativos" className="flex w-full flex-wrap justify-center gap-1.5 pb-1">
              {vazio.filtros.map((f) => <li key={f} className="rounded-full border bg-muted px-2.5 py-1 text-xs font-medium text-secondary-foreground">{f}</li>)}
            </ul>
          )}
          {vazio?.acao && <Button variant="outline" onClick={vazio.acao.onClick} className="h-10 rounded-lg">{IconeAcao && <IconeAcao aria-hidden />}{vazio.acao.rotulo}</Button>}
        </EstadoVazio>
      </div>
    )
  }

  const cabecalho = (id: string, titulo: string, podeOrdenar: boolean, extra?: string) => {
    const ativa = ordem?.coluna === id
    const Seta = !ativa ? ChevronsUpDown : ordem.direcao === "asc" ? ArrowUp : ArrowDown
    return (
      <th key={id} role="columnheader" scope="col" aria-sort={ativa ? (ordem.direcao === "asc" ? "ascending" : "descending") : undefined} className={cn(CABECALHO, extra)}>
        {podeOrdenar ? (
          <button type="button" onClick={() => alternarOrdem(id)} className={cn("inline-flex items-center gap-1 rounded-sm font-semibold hover:text-foreground", ativa && "text-foreground", FOCO)}>
            {titulo}<Seta aria-hidden className={cn("h-3.5 w-3.5", !ativa && "opacity-60")} />
          </button>
        ) : titulo}
      </th>
    )
  }

  return (
    <div className={caixa}>
      {ocupada && <Progresso />}

      {!!erro && (
        <div role="alert" className="flex flex-wrap items-center gap-3 border-b border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800">
          <AlertTriangle aria-hidden className="h-4 w-4 shrink-0" />
          <span className="min-w-0 flex-1">Não foi possível atualizar. Exibindo os últimos dados carregados.</span>
          {onTentarNovamente && <Button variant="outline" size="sm" onClick={onTentarNovamente}>Tentar de novo</Button>}
        </div>
      )}

      {!lista && ordenaveis.length > 0 && (
        <div className="flex items-center gap-2 border-b bg-muted px-4 py-2 @2xl:hidden">
          <label className="flex min-w-0 flex-1 items-center gap-2 text-xs font-medium text-muted-foreground">
            <span className="shrink-0">Ordenar por</span>
            <select value={ordem?.coluna ?? ""} onChange={(e) => e.target.value && alternarOrdem(e.target.value)}
              className={cn("h-11 min-w-0 flex-1 rounded-lg border border-input bg-card px-2 text-sm text-foreground", FOCO)}>
              {!ordem && <option value="">Padrão</option>}
              {ordenaveis.map((o) => <option key={o.id} value={o.id}>{o.titulo}</option>)}
            </select>
          </label>
          {ordem && (
            <Button variant="outline" size="icon" className="h-11 w-11 shrink-0" onClick={() => alternarOrdem(ordem.coluna)} aria-label={ordem.direcao === "asc" ? "Ordem crescente. Inverter" : "Ordem decrescente. Inverter"}>
              {ordem.direcao === "asc" ? <ArrowUp aria-hidden /> : <ArrowDown aria-hidden />}
            </Button>
          )}
        </div>
      )}

      <div ref={areaRef} aria-busy={esqueleto || ocupada} className={cn(alturaMaxima && "@2xl:max-h-(--listagem-altura) @2xl:overflow-auto")}
        style={alturaMaxima ? ({ "--listagem-altura": alturaMaxima } as React.CSSProperties) : undefined}>
        {esqueleto && <span role="status" className="sr-only">Carregando {rotulo.toLowerCase()}...</span>}
        <table role="table" aria-label={rotulo} className="block w-full text-sm @2xl:table @2xl:border-separate @2xl:border-spacing-0">
          <thead role="rowgroup" className="hidden @2xl:table-header-group">
            <tr role="row">
              {cabecalho("nome", tituloNome, !!ordenarPorNome)}
              {colunas.map((c) => cabecalho(c.id, c.titulo, !!(c.valor || c.ordenavel), cn("hidden", PRIORIDADE[c.prioridade ?? 1], c.alinhar === "direita" && "text-right")))}
              {status && cabecalho("status", "Situação", false)}
              {temAcoes && <th role="columnheader" scope="col" className={cn(CABECALHO, "text-right")}>Ações</th>}
            </tr>
          </thead>
          <tbody role="rowgroup" className="block divide-y @2xl:table-row-group @2xl:[&>tr:not(:last-child)>td]:border-b">
            {esqueleto
              ? Array.from({ length: Math.min(tamanho || 6, 8) }, (_, i) => (
                <tr key={i} role="row" aria-hidden className="grid grid-cols-2 gap-3 p-4 @2xl:table-row @2xl:p-0">
                  <td className={cn(CELULA, "col-span-2")}>
                    <div className="flex items-center gap-3">
                      <Skeleton className="h-10 w-10 shrink-0 rounded-full" />
                      <div className="flex-1 space-y-2"><Skeleton className="h-3.5 w-3/5 max-w-48" /><Skeleton className="h-3 w-2/5 max-w-32" /></div>
                    </div>
                  </td>
                  {colunas.map((c) => <td key={c.id} className={cn(CELULA, "block", PRIORIDADE[c.prioridade ?? 1])}><Skeleton className="h-3.5 w-20" /></td>)}
                  {status && <td className={CELULA}><Skeleton className="h-6 w-24 rounded-full" /></td>}
                  {temAcoes && <td className={CELULA}><Skeleton className="ml-auto h-9 w-24" /></td>}
                </tr>
              ))
              : visiveis.map((item) => {
                const id = chave(item)
                const titulo = nome(item)
                const marcado = selecionado === id
                const novo = destacados.includes(id)
                const situacao = status?.(item)
                return (
                  <tr key={id} role="row" data-selecionado={marcado || undefined} data-destaque={novo || undefined}
                    onClick={onAbrir ? (e) => {
                      const alvoClique = e.target as HTMLElement
                      // Ignora controles da linha, cliques vindos de modais (portais) e seleção de texto
                      if (!e.currentTarget.contains(alvoClique) || alvoClique.closest("button, a, input, select, label") || window.getSelection()?.toString()) return
                      onAbrir(item)
                    } : undefined}
                    className={cn("listagem-linha relative grid gap-x-4 gap-y-3 transition-colors @2xl:table-row @2xl:p-0",
                      enxuta ? "grid-cols-[minmax(0,1fr)_auto] items-center px-4 py-3" : "grid-cols-2 p-4",
                      onAbrir && "cursor-pointer",
                      marcado ? "bg-brand-soft" : "hover:bg-muted/60 focus-within:bg-muted/60")}>
                    <td role="cell" className={cn(CELULA, !enxuta && "col-span-2", "@2xl:min-w-56", (marcado || novo) && "@2xl:shadow-[inset_3px_0_0_var(--primary)]")}>
                      <div className={cn("flex gap-3", meta ? "items-start" : "items-center")}>
                        <AvatarIniciais nome={titulo} />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            {onAbrir ? (
                              <button type="button" data-linha-abrir aria-current={marcado || undefined} onClick={() => onAbrir(item)}
                                onKeyDown={(e) => {
                                  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return
                                  e.preventDefault()
                                  const botoes = [...(areaRef.current?.querySelectorAll<HTMLButtonElement>("[data-linha-abrir]") ?? [])]
                                  botoes[botoes.indexOf(e.currentTarget) + (e.key === "ArrowDown" ? 1 : -1)]?.focus()
                                }}
                                className={cn("min-w-0 rounded-sm text-left text-sm font-semibold text-foreground break-words hover:underline", FOCO)}>
                                {titulo}
                              </button>
                            ) : <span className="min-w-0 text-sm font-semibold text-foreground break-words">{titulo}</span>}
                            {novo && <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-foreground">Atualizado</span>}
                          </div>
                          {meta && <div className="mt-0.5 text-xs text-muted-foreground tabular-nums break-words">{meta(item)}</div>}
                          {/* Na tabela, o que não coube como coluna aparece aqui: nenhum dado some */}
                          {recolhidas.length > 0 && (
                            <dl className={cn("mt-1.5 hidden flex-wrap gap-x-3 gap-y-0.5 text-xs tabular-nums @2xl:flex", recolhidas.some((c) => c.prioridade === 3) ? "@6xl:hidden" : "@4xl:hidden")}>
                              {recolhidas.map((c) => (
                                <div key={c.id} className={cn("flex min-w-0 gap-1", c.prioridade === 2 && "@4xl:hidden")}>
                                  <dt className="shrink-0 text-muted-foreground">{c.titulo}:</dt>
                                  <dd className="min-w-0 break-words text-secondary-foreground [&_.block]:mr-1 [&_.block]:inline">{c.celula(item)}</dd>
                                </div>
                              ))}
                            </dl>
                          )}
                        </div>
                      </div>
                    </td>

                    {colunas.map((c) => (
                      <td key={c.id} role="cell" className={cn(CELULA, "block break-words tabular-nums", PRIORIDADE[c.prioridade ?? 1], c.alinhar === "direita" && "@2xl:text-right", c.className)}>
                        <span aria-hidden className="block text-xs text-muted-foreground @2xl:hidden">{c.titulo}</span>
                        {c.celula(item)}
                      </td>
                    ))}

                    {status && (
                      <td role="cell" className={cn(CELULA, "block @2xl:table-cell")}>
                        <span aria-hidden className="block pb-1 text-xs text-muted-foreground @2xl:hidden">Situação</span>
                        {situacao ? <SeloStatus {...situacao} /> : <span className="text-muted-foreground">-</span>}
                      </td>
                    )}

                    {temAcoes && (
                      <td role="cell" className={cn(CELULA, !enxuta && "col-span-2", "@2xl:w-px")}>
                        <div className="flex flex-wrap items-center justify-end gap-1 @2xl:flex-nowrap">
                          {acoesExtras?.(item)}
                          {acoes?.(item).map((a) => (
                            <Tooltip key={a.rotulo}>
                              <TooltipTrigger asChild>
                                <Button type="button" variant="ghost" size="icon" onClick={a.onClick} disabled={a.ocupado || a.desabilitado} aria-busy={a.ocupado}
                                  aria-label={`${a.rotulo}: ${titulo}`}
                                  className={cn("h-11 w-11 rounded-lg @2xl:h-9 @2xl:w-9", a.perigo && "text-destructive hover:bg-red-50 hover:text-destructive")}>
                                  {a.ocupado ? <Loader2 aria-hidden className="animate-spin" /> : <a.icon aria-hidden />}
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent className="bg-foreground text-background [&_svg]:bg-foreground [&_svg]:fill-foreground">{a.rotulo}</TooltipContent>
                            </Tooltip>
                          ))}
                        </div>
                      </td>
                    )}
                  </tr>
                )
              })}
          </tbody>
        </table>
      </div>

      {!esqueleto && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3">
          <p aria-live="polite" className="text-xs text-muted-foreground tabular-nums">
            Mostrando <b className="text-foreground">{numero(inicio + 1)}–{numero(inicio + visiveis.length)}</b> de <b className="text-foreground">{numero(total)}</b>
          </p>
          {paginas > 1 && !carregarMais && (
            <nav aria-label="Paginação" className="flex flex-wrap items-center gap-1">
              <Button variant="outline" size="sm" onClick={() => irPara(pagina - 1)} disabled={pagina <= 1} className="h-11 rounded-lg @2xl:h-9"><ChevronLeft aria-hidden /> Anterior</Button>
              <span className="px-2 text-xs text-muted-foreground tabular-nums @2xl:hidden">Página {numero(pagina)} de {numero(paginas)}</span>
              <div className="hidden items-center gap-1 @2xl:flex">
                {numerosDePagina(pagina, paginas).map((p, i) => p === null
                  ? <span key={`salto-${i}`} aria-hidden className="px-1 text-muted-foreground">…</span>
                  : (
                    <Button key={p} variant={p === pagina ? "default" : "ghost"} size="icon" onClick={() => irPara(p)} aria-label={`Página ${p}`} aria-current={p === pagina ? "page" : undefined} className="rounded-lg tabular-nums">
                      {numero(p)}
                    </Button>
                  ))}
              </div>
              <Button variant="outline" size="sm" onClick={() => irPara(pagina + 1)} disabled={pagina >= paginas} className="h-11 rounded-lg @2xl:h-9">Próxima <ChevronRight aria-hidden /></Button>
            </nav>
          )}
          {carregarMais && itens.length < carregarMais.total && (
            <BotaoOcupado variant="outline" ocupado={!!carregarMais.carregando} textoOcupado="Carregando..." onClick={carregarMais.onCarregarMais} className="h-11 rounded-lg @2xl:h-9">
              Carregar mais
            </BotaoOcupado>
          )}
        </div>
      )}
    </div>
  )
}

/** Primeira, última e vizinhas da atual; `null` marca um salto. */
function numerosDePagina(atual: number, total: number): (number | null)[] {
  const lista = [...new Set([1, atual - 1, atual, atual + 1, total])].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b)
  return lista.flatMap((p, i) => (i && p - lista[i - 1] > 1 ? [null, p] : [p]))
}

function Progresso() {
  return (
    <div role="status" className="pointer-events-none absolute inset-x-0 top-0 z-20">
      <div className="h-0.5 overflow-hidden bg-brand-soft"><div className="listagem-progresso h-full w-1/3 bg-primary" /></div>
      <span className="absolute right-3 top-1.5 inline-flex items-center gap-1.5 rounded-full border bg-card px-2.5 py-1 text-xs font-medium text-secondary-foreground shadow-sm">
        <Loader2 aria-hidden className="h-3.5 w-3.5 animate-spin text-primary" /> Atualizando...
      </span>
    </div>
  )
}
