"use client"
import { Cartao, BuscaPilula, BOTAO_REDONDO, CARTAO, LISTA_NO_CARTAO } from "./blocos"
import { useState, useEffect, useMemo } from "react"
import { createBrowserClient } from "@supabase/ssr"
import { RefreshCw, CheckCircle2, Search, Loader2, UserPlus, Trash2, Undo2, ChevronLeft, ChevronRight, X, ClipboardList, Clock, ListChecks } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { format, addDays, parseISO } from "date-fns"
import { ptBR } from "date-fns/locale"
import { useAuth } from "@/lib/auth-context"
import { upsertMasterPatient } from "@/lib/patient-search"

import { avisar, confirmar } from "@/lib/feedback"
import { cn } from "@/lib/utils"
import { Kpi, FOCO, campoSelect } from "@/components/central-dashboards/ui"
import { Listagem, BotaoOcupado, useDestaque } from "@/components/listagem"
import { CabecalhoPagina, ICONES } from "@/components/pagina"
import { ehPacienteTeste } from "@/lib/paciente-teste"
export default function SisregTab() {
  const [date, setDate] = useState(format(new Date(), 'yyyy-MM-dd'))
  const [imports, setImports] = useState<any[]>([])
  const [searchTerm, setSearchTerm] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [erroCarga, setErroCarga] = useState(false)
  const [processingId, setProcessingId] = useState<string | null>(null)
  const [destaque, destacar] = useDestaque()
  const [progresso, setProgresso] = useState(0)
  const [situacao, setSituacao] = useState<"todos" | "pendente" | "autorizado">("todos")
  
  const { user } = useAuth()
  const supabase = useMemo(() => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!), [])

  const loadImports = async () => {
    setIsLoading(true)
    setErroCarga(false)
    try {
      const { data: importData, error } = await supabase
        .from("exam_sisreg_import")
        .select("*")
        .eq("exam_date", date)
        .order("patient_name")
      if (error) setErroCarga(true)
      
      if (importData) {
        const grouped: Record<string, any> = {}

        importData.forEach(item => {
          // Ignorar consultas e eletrocardiogramas (Filtro solicitado pelo usuário)
          const procUpper = item.procedure_name.toUpperCase()
          if (procUpper.includes("CONSULTA") || procUpper.includes("ELETROCARDIOGRAMA")) return

          if (!grouped[item.cns]) {
            grouped[item.cns] = { ...item, procedures: [item.procedure_name], ids: [item.id] }
          } else {
            grouped[item.cns].procedures.push(item.procedure_name)
            grouped[item.cns].ids.push(item.id)
          }
        })
        setImports(Object.values(grouped))
      }
    } catch (e) {
      console.error(e)
      setErroCarga(true)
    } finally {
      setIsLoading(false)
    }
  }

  const handleDirectSchedule = async (patient: any, recarregar = true) => {
    setProcessingId(patient.cns)
    try {
      // 1. Cadastro Mestre Compacto
      await upsertMasterPatient({
        full_name: patient.patient_name.toUpperCase(),
        sus: patient.cns,
        origem_cadastro: 'sisreg_direct'
      })

      // 2. Criar Agendamentos Diretos (Sem vínculo com vaga ou grupo HTO)
      const inserts = patient.procedures.map((sisregProc: string) => ({
        patient_name: patient.patient_name.toUpperCase(),
        sus: patient.cns,
        exam_date: patient.exam_date,
        exam_time: "08:00",
        procedure_name: sisregProc, // Uso direto do nome do SISREG
        exam_type: "SISREG",
        status: 'agendado',
        receptionist_name: user?.name || "SISREG",
        chave_sisreg: ""
      }))

      const { error: apptError } = await supabase.from("exam_appointments").insert(inserts)
      if (apptError) throw new Error(apptError.message)

      // 3. Confirmar na Importação
      const { error: confError } = await supabase.from("exam_sisreg_import").update({ status: 'confirmed' }).in("id", patient.ids)

      if (recarregar) {
        if (confError) avisar("Agendamento criado, mas não foi possível marcar a importação como autorizada.", "aviso")
        else avisar(`Entrada de ${patient.patient_name} autorizada.`, "sucesso")
        destacar(patient.cns)
        await loadImports()
      }
      return true
    } catch (e: any) {
      console.error(e)
      avisar(`Erro: ${e.message}`)
      return false
    } finally {
      setProcessingId(null)
    }
  }

  const handleUnconfirm = async (patient: any) => {
    if (!(await confirmar(`Deseja cancelar o agendamento de ${patient.patient_name}?`))) return
    setProcessingId(patient.cns)
    try {
      const { error: e1 } = await supabase.from("exam_appointments").delete().eq("sus", patient.cns).eq("exam_date", patient.exam_date).or(`chave_sisreg.eq.IMPORT_SISREG,chave_sisreg.eq.`)
      const { error: e2 } = await supabase.from("exam_sisreg_import").update({ status: 'pending' }).in("id", patient.ids)
      if (e1 || e2) avisar("Erro ao desfazer.", "erro")
      else { avisar("Agendamento removido.", "sucesso"); destacar(patient.cns) }
      await loadImports()
    } catch (e) {
      console.error(e)
      avisar("Erro ao desfazer.")
    } finally {
      setProcessingId(null)
    }
  }

  const handleDelete = async (item: any) => {
    if (!(await confirmar(`Remover ${item.patient_name} da importação? Ele deixa de aparecer nesta lista.`))) return
    setProcessingId(item.cns)
    try {
      const { error } = await supabase.from("exam_sisreg_import").delete().in("id", item.ids)
      if (error) { avisar("Erro ao remover."); return }
      avisar("Paciente removido da importação.", "sucesso")
      await loadImports()
    } finally {
      setProcessingId(null)
    }
  }

  const [emLote, setEmLote] = useState(false)
  const autorizarTodos = async (alvos: any[]) => {
    if (alvos.length === 0) return
    if (!(await confirmar(`Autorizar a entrada dos ${alvos.length} pacientes que estão aguardando? Cada um será agendado às 08:00.`))) return
    setEmLote(true)
    let ok = 0
    setProgresso(0)
    for (const item of alvos) { if (await handleDirectSchedule(item, false)) ok++; setProgresso(p => p + 1) }
    setEmLote(false)
    avisar(ok === alvos.length ? `${ok} pacientes autorizados.` : `${ok} de ${alvos.length} autorizados. Os demais deram erro, tente de novo.`)
    loadImports()
  }
  const irDia = (n: number) => setDate(format(addDays(parseISO(date), n), 'yyyy-MM-dd'))

  useEffect(() => { setImports([]); loadImports() }, [date])

  const filteredImports = useMemo(() => {
    if (!searchTerm) return imports
    const s = searchTerm.toUpperCase()
    return imports.filter(item => 
      item.patient_name.toUpperCase().includes(s) || 
      item.cns.includes(s)
    )
  }, [imports, searchTerm])

  const contagem = {
    todos: filteredImports.length,
    pendente: filteredImports.filter(i => i.status !== 'confirmed').length,
    autorizado: filteredImports.filter(i => i.status === 'confirmed').length,
  }
  const lista = filteredImports.filter(i => situacao === "todos" || (situacao === "autorizado") === (i.status === 'confirmed'))

  const pendentesLista = filteredImports.filter(i => i.status !== 'confirmed')
  const reais = imports.filter(i => !ehPacienteTeste(i.patient_name))
  const pctAut = reais.length > 0 ? Math.round((reais.filter(i => i.status === 'confirmed').length / reais.length) * 100) : 0

  return (
    <div className="space-y-4 pb-12">
      <CabecalhoPagina icon={ICONES.importar} titulo="Pacientes SISREG"
        descricao={<span className="block first-letter:uppercase">{format(parseISO(date), "EEEE, dd 'de' MMMM", { locale: ptBR })}</span>}
        meio={!erroCarga && (
          <div role="group" aria-label="Situação da importação" className={cn(CARTAO, "grid grid-cols-3 gap-1 p-1 max-w-2xl xl:mx-auto")}>
            {([
              { id: "pendente", rotulo: "Aguardando", valor: reais.filter(i => i.status !== 'confirmed').length, dica: "Esperam autorização", icon: ICONES.pendente },
              { id: "autorizado", rotulo: "Autorizados", valor: reais.filter(i => i.status === 'confirmed').length, dica: `${pctAut}% do dia`, icon: ICONES.concluido },
              { id: "todos", rotulo: "Importados", valor: imports.length, dica: "Pacientes do SISREG no dia", icon: ICONES.fila },
            ] as const).map(it => (
              <button key={it.id} type="button" onClick={() => setSituacao(it.id)} aria-pressed={situacao === it.id} title={it.dica}
                className={cn("min-w-0 h-12 rounded-2xl px-2 flex items-center justify-center gap-2 transition-colors", FOCO,
                  situacao === it.id ? "bg-primary text-primary-foreground" : "bg-muted/60 text-foreground hover:bg-muted")}>
                <it.icon aria-hidden className="h-4 w-4 shrink-0 max-2xl:hidden" />
                <span className="text-xl font-semibold tabular-nums">{it.valor}</span>
                <span className="truncate text-xs font-medium">{it.rotulo}</span>
              </button>
            ))}
          </div>
        )}
        acoes={<>
          <Button variant="outline" onClick={loadImports} disabled={isLoading || emLote} className="rounded-lg border-input">
            <RefreshCw aria-hidden className={cn("h-4 w-4", isLoading && "animate-spin")} /> Sincronizar
          </Button>
          {!erroCarga && pendentesLista.length > 0 && (
            <Button onClick={() => autorizarTodos(pendentesLista)} disabled={emLote || isLoading || !!processingId} aria-busy={emLote} className="rounded-lg">
              {emLote ? <><Loader2 aria-hidden className="h-4 w-4 animate-spin" /> Autorizando ({progresso} concluídos)</> : <><ListChecks aria-hidden className="h-4 w-4" /> Autorizar todos ({pendentesLista.length})</>}
            </Button>
          )}
        </>} />

      <Cartao icon={ICONES.importar} titulo="Pacientes importados"
        acoes={<>
          <div role="group" aria-label="Data da importação" className="flex items-center gap-2">
            <button type="button" onClick={() => irDia(-1)} aria-label="Dia anterior" className={BOTAO_REDONDO}><ChevronLeft aria-hidden className="h-4 w-4" /></button>
            <input type="date" aria-label="Data da importação" value={date} onChange={e => e.target.value && setDate(e.target.value)} className={cn(campoSelect, "h-10 rounded-full w-40")} />
            <button type="button" onClick={() => irDia(1)} aria-label="Próximo dia" className={BOTAO_REDONDO}><ChevronRight aria-hidden className="h-4 w-4" /></button>
            <Button variant="outline" onClick={() => setDate(format(new Date(), 'yyyy-MM-dd'))} className="h-10 rounded-full border-input">Hoje</Button>
          </div>
          <BuscaPilula rotulo="Buscar paciente" placeholder="Nome ou cartão SUS" valor={searchTerm} onChange={setSearchTerm} className="sm:max-w-sm" />
        </>}>
          <Listagem<any>
            className={LISTA_NO_CARTAO}
            rotulo="Pacientes importados do SISREG"
            itens={lista}
            chave={i => i.cns}
            nome={i => i.patient_name}
            meta={i => `SUS ${i.cns}`}
            ordenarPorNome
            colunas={[{ id: "procedimentos", titulo: "Procedimentos", celula: i => (
              <>
                <span className="block text-xs text-muted-foreground mb-1">{i.procedures.length} {i.procedures.length === 1 ? "procedimento" : "procedimentos"}</span>
                <span className="flex flex-wrap gap-1.5">
                  {i.procedures.map((p: string, pi: number) => <span key={pi} className="px-2 py-0.5 rounded-md bg-muted text-xs text-secondary-foreground">{p}</span>)}
                </span>
              </>
            ), className: "col-span-2" }]}
            status={i => i.status === 'confirmed' ? { rotulo: "Autorizado", tom: "sucesso" } : { rotulo: "Aguardando", tom: "atencao" }}
            acoesExtras={i => {
              const ocupado = processingId === i.cns
              const travado = !!processingId || emLote
              return i.status === 'confirmed' ? (
                <BotaoOcupado variant="outline" size="sm" ocupado={ocupado} textoOcupado="Desfazendo..." disabled={travado} onClick={() => handleUnconfirm(i)} aria-label={`Desfazer autorização de ${i.patient_name}`} className="h-11 rounded-lg border-input @2xl:h-9"><Undo2 aria-hidden /> Desfazer</BotaoOcupado>
              ) : (
                <>
                  <Button variant="ghost" size="icon" aria-label={`Remover ${i.patient_name} da importação`} title="Remover da importação" disabled={travado} onClick={() => handleDelete(i)} className="h-11 w-11 rounded-lg text-destructive hover:bg-red-50 hover:text-destructive @2xl:h-9 @2xl:w-9">
                    <Trash2 aria-hidden />
                  </Button>
                  <BotaoOcupado variant="outline" size="sm" ocupado={ocupado} textoOcupado="Processando..." disabled={travado} onClick={() => handleDirectSchedule(i)} aria-label={`Autorizar entrada de ${i.patient_name}`} className="h-11 rounded-lg border-input @2xl:h-9"><UserPlus aria-hidden /> Autorizar entrada</BotaoOcupado>
                </>
              )
            }}
            destaque={destaque}
            porPagina={25}
            chaveFiltro={`${date}|${searchTerm}|${situacao}`}
            carregando={isLoading}
            erro={erroCarga}
            onTentarNovamente={loadImports}
            vazio={{
              icon: ICONES.importar,
              titulo: imports.length === 0 ? "Nenhum paciente importado nesta data" : "Nenhum paciente neste filtro",
              dica: imports.length === 0 ? "Escolha outra data ou clique em Sincronizar." : "Mude a situação ou a busca.",
              filtros: imports.length === 0 ? [] : [...(situacao !== "todos" ? [`Situação: ${situacao === "pendente" ? "aguardando" : "autorizados"}`] : []), ...(searchTerm ? [`Busca: ${searchTerm}`] : [])],
              acao: imports.length === 0 ? undefined : { rotulo: "Limpar filtros", onClick: () => { setSearchTerm(""); setSituacao("todos") } },
            }}
          />
      </Cartao>
    </div>
  )
}
