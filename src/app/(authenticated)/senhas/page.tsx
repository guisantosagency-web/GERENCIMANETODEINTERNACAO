"use client"

import { useCallback, useEffect, useState } from "react"
import { Megaphone, RotateCcw, UserX } from "lucide-react"
import { Button } from "@/components/ui/button"
import { BotaoOcupado } from "@/components/listagem"
import { CabecalhoPagina, ICONES } from "@/components/pagina"
import { useAuth } from "@/lib/auth-context"
import { avisar } from "@/lib/feedback"
import { menuDoUsuario } from "@/lib/menu"
import { cn } from "@/lib/utils"
import { SERVICOS, clienteSenhas, hojeSenhas, type Senha, type ServicoId } from "@/lib/senhas"

export default function SenhasPage() {
  const { user } = useAuth()
  const acessos = menuDoUsuario(user).map((m) => m.id)
  const meus = SERVICOS.filter((s) => acessos.includes(s.menu))
  const [escolhido, setEscolhido] = useState<ServicoId | null>(null)
  const servico = meus.find((s) => s.id === escolhido) || meus[0]
  const [senhas, setSenhas] = useState<Senha[]>([])
  const [erro, setErro] = useState(false)
  const [ocupado, setOcupado] = useState(false)

  const carregar = useCallback(async () => {
    const { data, error } = await clienteSenhas().from("senhas").select("*").eq("dia", hojeSenhas()).order("created_at")
    setErro(!!error)
    if (!error) setSenhas((data || []) as Senha[])
  }, [])

  useEffect(() => {
    carregar()
    const t = setInterval(carregar, 5000)
    return () => clearInterval(t)
  }, [carregar])

  if (!servico) return <p className="rounded-3xl bg-card p-6 text-muted-foreground">Seu acesso não atende nenhuma fila de senhas.</p>

  const fila = senhas.filter((s) => s.servico === servico.id && s.status === "aguardando")
  const atual = senhas.find((s) => s.servico === servico.id && s.status === "chamada")

  const executar = async (acao: () => PromiseLike<{ data: unknown; error: unknown }>, ok: (data: unknown) => void) => {
    if (ocupado) return
    setOcupado(true)
    try {
      const { data, error } = await acao()
      if (error) avisar("Não foi possível concluir. Confira a internet e tente de novo.", "erro")
      else ok(data)
      await carregar()
    } catch {
      avisar("Sem conexão. Tente novamente.", "erro")
    } finally {
      setOcupado(false)
    }
  }

  const chamar = () => executar(
    () => clienteSenhas().rpc("chamar_senha", { p_servico: servico.id, p_guiche: servico.guiche, p_usuario: user?.name ?? null }),
    (data) => {
      const s = (data as Senha[] | null)?.[0]
      avisar(s ? `Senha ${s.codigo} chamada no painel.` : "Não há senha aguardando.", s ? "sucesso" : "aviso")
    },
  )

  return (
    <div className="space-y-4">
      <CabecalhoPagina icon={ICONES.paciente} titulo="Senhas" descricao={`${servico.guiche} · 2 prioridades para cada 1 normal`} />

      <div role="tablist" aria-label="Filas de atendimento" className="flex flex-wrap gap-2">
        {meus.map((s) => {
          const n = senhas.filter((x) => x.servico === s.id && x.status === "aguardando").length
          const ativo = s.id === servico.id
          return (
            <button key={s.id} role="tab" aria-selected={ativo} type="button" onClick={() => setEscolhido(s.id)}
              className={cn("flex h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold", ativo ? "bg-brand-strong text-white" : "bg-card text-foreground hover:bg-brand-soft")}>
              {s.nome}
              <span className={cn("rounded-full px-2 py-0.5 text-xs tabular-nums", ativo ? "bg-white text-primary" : "bg-muted")}>{n}</span>
            </button>
          )
        })}
      </div>

      {erro && <p role="alert" className="rounded-2xl bg-card p-4 text-sm font-semibold text-destructive">Não foi possível atualizar as senhas. Confira a internet; a tela tenta de novo sozinha.</p>}

      <div className="grid gap-4 lg:min-h-[60dvh] lg:grid-cols-2">
        <section className="flex flex-col items-center justify-center gap-5 rounded-3xl bg-card p-6 text-center">
          <h2 className="text-sm font-semibold text-muted-foreground">Em atendimento</h2>
          <p className="font-space text-[clamp(4rem,14dvh,8rem)] leading-none font-black tabular-nums text-primary">{atual?.codigo ?? "—"}</p>
          <BotaoOcupado size="lg" ocupado={ocupado} disabled={!fila.length} onClick={chamar} className="w-full max-w-sm">
            <Megaphone aria-hidden /> Chamar próxima
          </BotaoOcupado>
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="outline" disabled={!atual || ocupado} onClick={() => atual && executar(
              () => clienteSenhas().rpc("rechamar_senha", { p_id: atual.id, p_guiche: servico.guiche }),
              () => avisar(`Senha ${atual.codigo} chamada de novo.`, "sucesso"))}>
              <RotateCcw aria-hidden /> Chamar de novo
            </Button>
            <Button variant="outline" disabled={!atual || ocupado} onClick={() => atual && executar(
              () => clienteSenhas().rpc("faltou_senha", { p_id: atual.id }),
              () => avisar(`Senha ${atual.codigo} marcada como não compareceu.`, "sucesso"))}>
              <UserX aria-hidden /> Não compareceu
            </Button>
          </div>
        </section>

        <section className="rounded-3xl bg-card p-6">
          <h2 className="mb-3 text-sm font-semibold text-muted-foreground">Aguardando ({fila.length})</h2>
          {fila.length ? (
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {[...fila].sort((a, b) => Number(b.prioridade) - Number(a.prioridade) || a.numero - b.numero).map((s) => (
                <li key={s.id} className={cn("rounded-2xl p-3 text-center", s.prioridade ? "bg-brand-soft ring-2 ring-primary/30" : "bg-muted")}>
                  <span className="block font-space text-xl font-black tabular-nums text-foreground">{s.codigo}</span>
                  <span className="block text-xs text-muted-foreground">{s.prioridade ? "Prioridade" : "Normal"}</span>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted-foreground">Nenhuma senha aguardando.</p>}
        </section>
      </div>
    </div>
  )
}
