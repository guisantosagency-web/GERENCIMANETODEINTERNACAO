"use client"

import { Cartao, Pilula, LISTA_NO_CARTAO } from "./blocos"
import { useState, useEffect, useMemo } from "react"
import { createBrowserClient } from "@supabase/ssr"
import { 
  Play, Loader2,
  CheckCircle2, X,
  UserMinus, RotateCcw, Volume2, Hourglass
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { format, parseISO, differenceInYears, differenceInMinutes } from "date-fns"
import { cn } from "@/lib/utils"
import { FOCO } from "@/components/central-dashboards/ui"
import { CabecalhoPagina, EstadoVazio, Grade, ICONES } from "@/components/pagina"
import { Skeleton } from "@/components/ui/skeleton"
import { Listagem, BotaoOcupado, useDestaque } from "@/components/listagem"
import { ehPacienteTeste } from "@/lib/paciente-teste"
import { useAuth } from "@/lib/auth-context"

import { avisar, confirmar } from "@/lib/feedback"
const BOTAO_ICONE = cn("h-10 w-10 shrink-0 grid place-items-center rounded-full border border-input bg-card hover:bg-muted disabled:opacity-60 transition-colors duration-150", FOCO)
const SITUACAO: Record<string, { rotulo: string; tom: "atencao" | "info" | "perigo" | "sucesso" | "neutro" }> = {
  presente: { rotulo: "Aguardando", tom: "atencao" },
  realizando: { rotulo: "Realizando", tom: "info" },
  falta: { rotulo: "Falta", tom: "perigo" },
  finalizado: { rotulo: "Finalizado", tom: "sucesso" },
}
// --------- Types ---------
type FilaItem = {
  id: string
  patient_name: string
  cpf?: string | null
  procedure_name: string
  exam_type: string
  status: string
  arrival_time: string | null
  birth_date: string | null
  priority: string
  chave_sisreg: string | null
}

type GroupedFilaItem = {
  patient_name: string
  cpf?: string | null
  arrival_time: string | null
  birth_date: string | null
  priority: string
  ids: string[]
  procedures: { id: string; name: string; type: string; status: string }[]
  status: string // Overall status (representative)
}

function getParentCategory(name: string): string {
  if (!name) return "OUTROS"
  const n = name.toUpperCase()
  if (n.includes("TOMOGRAFIA") || n.includes("ANGIOTOMOGRAFIA") || n.includes("ANGIO TC")) return "TOMOGRAFIA"
  if (n.includes("RAIO X") || n.includes("RX") || n.includes("RAIO-X")) return "RAIO X"
  if (n.includes("ULTRASSONOGRAFIA") || n.includes("USG") || n.includes("ECOGRAFIA") || n.includes("DOppler")) return "ULTRASSONOGRAFIA"
  if (n.includes("MAMOGRAFIA")) return "MAMOGRAFIA"
  if (n.includes("ELETROCARDIOGRAMA") || n.includes("ECG")) return "ELETROCARDIOGRAMA"
  if (n.includes("LABORATORIAI") || n.includes("SANGUE") || n.includes("URINA") || n.includes("BIOQUIMICA")) return "LABORATORIAIS"
  return "OUTROS"
}

// Nome curto exibido e falado no Painel de Chamada para cada tipo de exame
const NOME_NO_PAINEL: Record<string, string> = {
  "TOMOGRAFIA": "TOMOGRAFIA",
  "RAIO X": "RAIO X",
  "ULTRASSONOGRAFIA": "ULTRASSOM",
  "MAMOGRAFIA": "MAMOGRAFIA",
  "ELETROCARDIOGRAMA": "ELETROCARDIOGRAMA",
  "LABORATORIAIS": "LABORATÓRIO",
}

export default function FilaTab() {
  const [loading, setLoading] = useState(true)
  const [allData, setAllData] = useState<FilaItem[]>([])
  const [appointments, setAppointments] = useState<Record<string, GroupedFilaItem[]>>({})
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0])
  const { logos, user } = useAuth()
  const [agindo, setAgindo] = useState<string | null>(null)
  const [erroCarga, setErroCarga] = useState(false)
  const [destaque, destacar] = useDestaque()
  const [callingKey, setCallingKey] = useState<string | null>(null)
  const [filtro, setFiltro] = useState<"todos" | "presente" | "realizando" | "finalizado" | "falta">("todos")
  const [agora, setAgora] = useState(() => new Date())
  useEffect(() => { const t = setInterval(() => setAgora(new Date()), 30000); return () => clearInterval(t) }, [])

  const supabase = useMemo(() => createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  ), [])

  useEffect(() => { loadData() }, [selectedDate])

  async function loadData() {
    try {
      setLoading(true)
      setErroCarga(false)
      const { data, error } = await supabase
        .from("exam_appointments")
        .select("*")
        .eq("exam_date", selectedDate)
        .in("status", ["presente", "realizando", "finalizado", "falta"])
        .order("arrival_time", { ascending: true })

      if (error) throw error

      setAllData(data || [])

      // Grouping Logic: 
      // 1. By Normalized Category
      // 2. Inside Category, by Patient (Name + Arrival Time)
      const categoryGroups: Record<string, GroupedFilaItem[]> = {}

      const rawItems = (data || []) as FilaItem[]
      
      const processedCategoryGroups: Record<string, Record<string, GroupedFilaItem>> = {}

      rawItems.forEach(item => {
        const cat = getParentCategory(item.procedure_name)
        const patientKey = `${item.patient_name}-${item.arrival_time}`

        if (!processedCategoryGroups[cat]) processedCategoryGroups[cat] = {}
        
        if (!processedCategoryGroups[cat][patientKey]) {
          processedCategoryGroups[cat][patientKey] = {
            patient_name: item.patient_name,
            cpf: item.cpf,
            arrival_time: item.arrival_time,
            birth_date: item.birth_date,
            priority: item.priority,
            ids: [item.id],
            procedures: [{ id: item.id, name: item.procedure_name, type: item.exam_type, status: item.status }],
            status: item.status
          }
        } else {
          processedCategoryGroups[cat][patientKey].ids.push(item.id)
          processedCategoryGroups[cat][patientKey].procedures.push({ 
            id: item.id, 
            name: item.procedure_name, 
            type: item.exam_type, 
            status: item.status 
          })
          // Priority handling - if any is priority, the whole group is
          if (item.priority !== 'Sem Prioridade') processedCategoryGroups[cat][patientKey].priority = item.priority

          // Status handling - priority: realizando > presente > finalizado/falta
          const s = item.status
          const currentS = processedCategoryGroups[cat][patientKey].status
          if (s === 'realizando') processedCategoryGroups[cat][patientKey].status = 'realizando'
          else if (s === 'presente' && currentS !== 'realizando') processedCategoryGroups[cat][patientKey].status = 'presente'
          // else stay as is
        }
      })

      // Convert back to arrays
      Object.keys(processedCategoryGroups).forEach(cat => {
        categoryGroups[cat] = Object.values(processedCategoryGroups[cat])
      })

      setAppointments(categoryGroups)
    } catch (err) {
      console.error(err)
      setErroCarga(true)
    } finally {
      setLoading(false)
    }
  }

  async function updateStatus(ids: string[], newStatus: string) {
    try {
      const { error } = await supabase.from("exam_appointments").update({ status: newStatus }).in("id", ids)
      if (error) throw error
      await loadData()
      return true
    } catch (err) {
      console.error(err)
      avisar("Erro ao atualizar status")
      return false
    }
  }

  const chaveDe = (g: GroupedFilaItem) => `${g.patient_name}-${g.arrival_time}`
  const ocupado = (g: GroupedFilaItem) => callingKey === chaveDe(g) || agindo === chaveDe(g)

  async function mudarStatus(group: GroupedFilaItem, novo: string, mensagem: string) {
    if (ocupado(group)) return
    if (novo === "falta" && !(await confirmar({ mensagem: `Marcar falta para ${group.patient_name}?`, confirmarTexto: "Marcar falta", perigo: true }))) return
    setAgindo(chaveDe(group))
    try {
      if (await updateStatus(group.ids, novo)) { avisar(mensagem, "sucesso"); destacar(chaveDe(group)) }
    } finally {
      setAgindo(null)
    }
  }

  // Envia a chamada para o painel (/painel). Se for a primeira chamada,
  // também muda o status do paciente para "realizando".
  async function chamarPaciente(group: GroupedFilaItem, isRecall: boolean) {
    const key = `${group.patient_name}-${group.arrival_time}`
    setCallingKey(key)
    try {
      // No painel aparece só o tipo de exame (ex.: "ULTRASSOM"), sem a especificação
      const exames = Array.from(new Set(
        group.procedures.map(p => {
          const cat = getParentCategory(p.name)
          return cat === "OUTROS" ? (p.name || "EXAME").toUpperCase() : (NOME_NO_PAINEL[cat] || cat)
        })
      )).join(" • ")

      const { error: callError } = await supabase.from("chamadas").insert({
        tipo: "exame",
        paciente: group.patient_name.toUpperCase(),
        exame: exames,
        referencia_ids: group.ids,
        chamado_por: user?.name || null,
      })
      if (callError) {
        console.error(callError)
        avisar("Não foi possível enviar a chamada para o painel. Verifique se a tabela 'chamadas' foi criada no Supabase.")
      } else {
        avisar(`${group.patient_name} chamado no painel.`, "sucesso")
      }

      if (!isRecall) {
        await updateStatus(group.ids, 'realizando')
      }
    } finally {
      setCallingKey(null)
    }
  }

  async function handleCancel(group: GroupedFilaItem) {
    const ids = group.ids, name = group.patient_name
    if (!(await confirmar(`Remover os procedimentos de ${name} desta fila? Eles retornarão para o status 'agendado'.`))) return
    setAgindo(chaveDe(group))
    try {
      const { error } = await supabase.from("exam_appointments").update({ status: 'agendado', arrival_time: null }).in("id", ids)
      if (error) throw error
      avisar(`${name} removido da fila.`, "sucesso")
      await loadData()
    } catch (err) {
      console.error(err)
      avisar("Erro ao cancelar")
    } finally {
      setAgindo(null)
    }
  }

  const generateRelatorio = () => {
    const printWindow = window.open('', '_blank')
    if (!printWindow) { avisar("Não foi possível abrir o relatório. Libere os pop-ups do navegador.", "erro"); return }

    const logosHtml = `
      <div style="display:flex; align-items:center; gap:16px; margin-bottom:8px;">
        ${logos?.logo_hto ? `<img src="${logos.logo_hto}" style="height:56px; object-fit:contain;" />` : ""}
        ${logos?.logo_instituto ? `<img src="${logos.logo_instituto}" style="height:56px; object-fit:contain;" />` : ""}
        ${logos?.logo_maranhao ? `<img src="${logos.logo_maranhao}" style="height:56px; object-fit:contain;" />` : ""}
        ${logos?.logo_sus ? `<img src="${logos.logo_sus}" style="height:56px; object-fit:contain;" />` : ""}
      </div>
    `

    const content = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Fila de Atendimento - ${format(parseISO(selectedDate), 'dd/MM/yyyy')}</title>
        <style>
          @page { size: A4; margin: 15mm; }
          body { font-family: Arial, sans-serif; color: #111; line-height: 1.4; }
          .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #14b8a6; padding-bottom: 8px; margin-bottom: 12px; }
          .title { font-size: 18pt; font-weight: bold; text-transform: uppercase; color: #0f172a; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 10mm; font-size: 8.5pt; }
          th { background: #f0fdf4; border: 1px solid #d1fae5; padding: 2.5mm; font-size: 8.5pt; text-align: left; }
          td { border: 1px solid #e2e8f0; padding: 2.5mm; }
          .badge { padding: 2px 8px; border-radius: 4px; font-size: 7.5pt; font-weight: bold; }
          .presente { background: #fef3c7; color: #92400e; }
          .realizando { background: #dbeafe; color: #1e40af; }
          .finalizado { background: #d1fae5; color: #065f46; }
          .footer { margin-top: 10mm; text-align: center; font-size: 8pt; opacity: 0.5; border-top: 1px solid #ccc; padding-top: 5mm; }
        </style>
      </head>
      <body>
        <div class="header">
          ${logosHtml}
          <div>
            <div class="title">Fila de Atendimento</div>
            <div style="font-size:9pt; color:#64748b; margin-top:4px;">Data: ${format(parseISO(selectedDate), 'dd/MM/yyyy')} &nbsp;|&nbsp; Total: ${allData.length} exames</div>
          </div>
        </div>
        <table>
          <thead>
            <tr>
              <th width="8%">Chegada</th>
              <th width="28%">Paciente</th>
              <th width="40%">Procedimentos / Especificações</th>
              <th width="8%">Idade</th>
              <th width="10%">Status</th>
            </tr>
          </thead>
          <tbody>
            ${allData.sort((a,b) => (a.arrival_time || '').localeCompare(b.arrival_time || '')).map(p => {
              const age = p.birth_date ? differenceInYears(new Date(), parseISO(p.birth_date)) : "--"
              return `
              <tr>
                <td style="text-align: center;">${p.arrival_time ? format(new Date(p.arrival_time), 'HH:mm') : '--:--'}</td>
                <td><strong>${p.patient_name}</strong></td>
                <td>${p.procedure_name} ${p.exam_type ? `(${p.exam_type})` : ''}</td>
                <td style="text-align: center;">${age} anos</td>
                <td><span class="badge ${p.status}">${p.status.toUpperCase()}</span></td>
              </tr>`
            }).join('')}
          </tbody>
        </table>
        <div class="footer">HTO Caxias — Sistema de Gestão de Exames — Desenvolvido por Guilherme Santos · Avero Agency</div>
      </body>
      </html>
    `
    printWindow.document.write(content)
    printWindow.document.close()
    printWindow.print()
  }

  if (loading && allData.length === 0) {
    return (
      <div className="space-y-4" role="status">
        <span className="sr-only">Sincronizando fila...</span>
        <Skeleton className="h-16 rounded-xl" />
        <Skeleton className="h-72 rounded-xl" />
      </div>
    )
  }

  const todos = Object.values(appointments).flat()
  const contar = (st: string) => todos.filter(g => g.status === st && !ehPacienteTeste(g.patient_name, g.cpf)).length
  const categorias = Object.keys(appointments).sort()
  const proximos = categorias.flatMap(cat => {
    const g = appointments[cat].find(x => x.status === "presente" && !ehPacienteTeste(x.patient_name, x.cpf))
    return g ? [{ cat, g }] : []
  })
  const emAtendimento = categorias.flatMap(cat => appointments[cat].filter(g => g.status === "realizando").map(g => ({ cat, g })))

  return (
    <div className="space-y-4 animate-in fade-in duration-150 pb-20">
      <CabecalhoPagina
        icon={ICONES.fila}
        titulo="Fila de Atendimento"
        descricao={format(parseISO(selectedDate), 'dd/MM/yyyy')}
        meio={
          <div role="group" aria-label="Situação da fila" className="flex flex-wrap items-center gap-2 xl:justify-center">
            {([
              { v: "todos", r: "Todos" },
              { v: "presente", r: "Aguardando" },
              { v: "realizando", r: "Realizando" },
              { v: "finalizado", r: "Finalizados" },
              { v: "falta", r: "Faltas" },
            ] as const).map(x => (
              <Pilula key={x.v} ativa={filtro === x.v} onClick={() => setFiltro(filtro === x.v ? "todos" : x.v)} className="h-10">
                {x.r}<b className="tabular-nums">{x.v === "todos" ? todos.filter(g => !ehPacienteTeste(g.patient_name, g.cpf)).length : contar(x.v)}</b>
              </Pilula>
            ))}
          </div>
        }
        acoes={
          <>
            <BotaoOcupado type="button" variant="outline" onClick={() => loadData()} ocupado={loading} textoOcupado="Atualizando..." className="h-10 gap-2">
              <ICONES.atualizar aria-hidden className="h-4 w-4" /> Atualizar
            </BotaoOcupado>
            <Button asChild variant="outline" className="h-10 gap-2">
              <a href="/painel" target="_blank" rel="noopener noreferrer"><ICONES.painelTv aria-hidden className="h-4 w-4" /> Abrir painel</a>
            </Button>
          </>
        }
      />

      {categorias.length > 0 && (
        <Grade className="items-stretch">
          <Cartao icon={ICONES.chamar} titulo="Próximos a chamar" detalhe="O primeiro aguardando de cada exame" className="col-span-12 xl:col-span-8">
            <div className="px-4 pb-4">
              {proximos.length === 0 ? (
                <p className="text-sm text-muted-foreground">Ninguém aguardando.</p>
              ) : (
                <ul className="flex flex-wrap gap-3">
                  {proximos.map(({ cat, g }, i) => (
                    <li key={cat} className={cn("min-w-0 rounded-2xl p-4 flex items-end gap-3", i === 0 ? "grow-[2] basis-80 bg-primary text-primary-foreground" : "grow basis-52 bg-muted/60")}>
                      <div className="flex-1 min-w-0">
                        <p className={cn("text-xs", i === 0 ? "text-white/85" : "text-muted-foreground")}>{cat}</p>
                        <p className={cn("font-semibold break-words leading-tight", i === 0 ? "text-3xl" : "text-base")}>{g.patient_name}</p>
                      </div>
                      <button type="button" onClick={() => chamarPaciente(g, false)} disabled={ocupado(g)} aria-busy={callingKey === chaveDe(g)} aria-label={`Chamar ${g.patient_name} no painel`} title="Chamar no painel"
                        className={cn("h-12 w-12 shrink-0 grid place-items-center rounded-full disabled:opacity-50", FOCO, i === 0 ? "bg-white text-primary" : "bg-primary text-primary-foreground")}>
                        {callingKey === chaveDe(g) ? <Loader2 className="h-5 w-5 animate-spin" /> : <ICONES.chamar aria-hidden className="h-5 w-5" />}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Cartao>

          <Cartao icon={ICONES.atividade} titulo="Em atendimento" className="col-span-12 xl:col-span-4">
            <div className="px-4 pb-4 xl:max-h-72 overflow-y-auto">
              {emAtendimento.length === 0 ? (
                <p className="text-sm text-muted-foreground">Ninguém em atendimento.</p>
              ) : (
                <ul className="space-y-2">
                  {emAtendimento.map(({ cat, g }) => (
                    <li key={`${cat}-${g.patient_name}-${g.arrival_time}`} className="rounded-2xl bg-muted/60 p-3 flex items-center gap-3">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-foreground break-words">{g.patient_name}</p>
                        <p className="text-xs text-muted-foreground">{cat}</p>
                      </div>
                      <button onClick={() => chamarPaciente(g, true)} disabled={ocupado(g)} title="Rechamar no Painel" aria-label={`Rechamar ${g.patient_name} no painel`} className={BOTAO_ICONE}>
                        {callingKey === chaveDe(g) ? <Loader2 className="h-4 w-4 animate-spin" /> : <Volume2 aria-hidden className="h-4 w-4" />}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Cartao>
        </Grade>
      )}

      {/* CONTEÚDO */}
      {erroCarga && categorias.length === 0 ? (
        <EstadoVazio icon={ICONES.alerta} titulo="Não foi possível carregar a fila" dica="Verifique a conexão e tente novamente.">
          <Button variant="outline" onClick={() => loadData()}>Tentar de novo</Button>
        </EstadoVazio>
      ) : categorias.length === 0 ? (
        <EstadoVazio icon={ICONES.fila} titulo="Nenhum paciente em espera" dica="Quem chegar na recepção aparece aqui automaticamente." />
      ) : (
        <div className="grid grid-cols-1 2xl:grid-cols-2 gap-4 items-start">
            {erroCarga && (
              <div role="alert" className="2xl:col-span-2 flex flex-wrap items-center gap-3 rounded-3xl border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800">
                <span className="flex-1">Não foi possível atualizar. Exibindo os últimos dados carregados.</span>
                <Button variant="outline" size="sm" onClick={() => loadData()}>Tentar de novo</Button>
              </div>
            )}
            {todos.every(g => filtro !== "todos" && g.status !== filtro) && (
              <EstadoVazio icon={ICONES.filtrar} titulo="Nenhum paciente neste filtro." className="2xl:col-span-2">
                <Button variant="outline" onClick={() => setFiltro("todos")}>Mostrar todos</Button>
              </EstadoVazio>
            )}
          {categorias.map(category => {
            const lista = appointments[category].filter(g => filtro === "todos" || g.status === filtro)
            if (lista.length === 0) return null
            const naFila = appointments[category].filter(g => g.status === "presente" && !ehPacienteTeste(g.patient_name, g.cpf)).length
            return (
            <Cartao key={category} icon={ICONES.fila} titulo={category} className="2xl:last:odd:col-span-2"
              detalhe={<span className="tabular-nums">
                {lista.filter(g => !ehPacienteTeste(g.patient_name, g.cpf)).length} {lista.filter(g => !ehPacienteTeste(g.patient_name, g.cpf)).length === 1 ? "paciente" : "pacientes"}{naFila > 0 && <> · <b className="text-amber-800">{naFila} aguardando</b></>}
              </span>}>

              {/* Lista */}
              <Listagem<GroupedFilaItem>
                className={LISTA_NO_CARTAO}
                rotulo={`Fila de ${category}`}
                itens={lista}
                chave={chaveDe}
                nome={g => g.patient_name}
                meta={g => [
                  `Posição ${lista.indexOf(g) + 1}`,
                  g.birth_date ? `${differenceInYears(new Date(), parseISO(g.birth_date))} anos` : null,
                  g.priority !== 'Sem Prioridade' ? g.priority : "Atendimento normal",
                ].filter(Boolean).join(" · ")}
                colunas={[
                  { id: "chegada", titulo: "Chegada", celula: g => {
                    const chegada = g.arrival_time ? new Date(g.arrival_time) : null
                    const espera = chegada && ['presente', 'realizando'].includes(g.status) ? Math.max(0, differenceInMinutes(agora, chegada)) : null
                    return (
                      <>
                        <span className="font-semibold">{chegada ? format(chegada, 'HH:mm') : '--:--'}</span>
                        {espera !== null && (
                          <span className={cn("flex items-center gap-1 text-xs", espera >= 30 ? "text-destructive font-semibold" : espera >= 15 ? "text-amber-800 font-semibold" : "text-muted-foreground")}>
                            <Hourglass aria-hidden className="h-3 w-3" /> {espera < 60 ? `${espera} min` : `${Math.floor(espera / 60)}h${String(espera % 60).padStart(2, '0')}`}
                          </span>
                        )}
                      </>
                    )
                  } },
                  { id: "exames", titulo: "Exames", className: "col-span-2", celula: g => (
                    <span className="flex flex-wrap gap-1.5">
                      {g.procedures.map(p => (
                        <span key={p.id} className="inline-flex flex-col px-2 py-1 rounded-md bg-muted">
                          <span className="text-xs font-semibold text-foreground leading-tight">{p.name}</span>
                          <span className="text-xs text-muted-foreground">{p.type || 'Especificação geral'}</span>
                        </span>
                      ))}
                    </span>
                  ) },
                ]}
                status={g => SITUACAO[g.status] || { rotulo: g.status, tom: "neutro" }}
                acoesExtras={g => (
                  <>
                    {['presente', 'falta'].includes(g.status) && (
                      <BotaoOcupado size="sm" onClick={() => chamarPaciente(g, false)} ocupado={callingKey === chaveDe(g)} textoOcupado="Chamando..." disabled={ocupado(g)} title="Chamar Paciente no Painel" className="h-11 gap-1.5 @2xl:h-9">
                        <Play className="h-3.5 w-3.5" /> Chamada
                      </BotaoOcupado>
                    )}
                    {g.status === 'realizando' && (
                      <BotaoOcupado size="sm" onClick={() => mudarStatus(g, 'finalizado', "Atendimento concluído.")} ocupado={agindo === chaveDe(g)} textoOcupado="Salvando..." disabled={ocupado(g)} title="Finalizar Atendimento" className="h-11 gap-1.5 @2xl:h-9">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Finalizar
                      </BotaoOcupado>
                    )}
                  </>
                )}
                acoes={g => [
                  ...(g.status === 'presente' ? [{ rotulo: "Marcar falta", icon: UserMinus, perigo: true, onClick: () => mudarStatus(g, 'falta', "Falta registrada."), desabilitado: ocupado(g) }] : []),
                  ...(g.status === 'realizando' ? [
                    { rotulo: "Rechamar no painel", icon: Volume2, onClick: () => chamarPaciente(g, true), ocupado: callingKey === chaveDe(g), desabilitado: ocupado(g) },
                    { rotulo: "Voltar para espera", icon: RotateCcw, onClick: () => mudarStatus(g, 'presente', "Paciente voltou para a espera."), desabilitado: ocupado(g) },
                  ] : []),
                  ...(['finalizado', 'falta'].includes(g.status) ? [{ rotulo: "Reabrir e voltar para a fila", icon: RotateCcw, onClick: () => mudarStatus(g, 'presente', "Paciente voltou para a fila."), desabilitado: ocupado(g) }] : []),
                  { rotulo: "Remover da fila", icon: X, onClick: () => handleCancel(g), desabilitado: ocupado(g) },
                ]}
                destaque={destaque}
                atualizando={loading}
                alturaMaxima={null}
              />
            </Cartao>
            )
          })}
        </div>
      )}
    </div>
  )
}
