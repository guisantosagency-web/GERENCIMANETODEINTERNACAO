"use client"
import { FaixaStatus, Cartao, Pilula, BuscaPilula, LISTA_NO_CARTAO } from "./blocos"
import { useState, useEffect, useMemo } from "react"
import { maskCPF, maskCNS, soDigitos } from "@/lib/mascaras"
import { createBrowserClient } from "@supabase/ssr"
import {
  Users, Search, Edit3, RefreshCw,
  UserCircle, Globe, User, Save, MapPinOff, IdCard, CreditCard, ArrowDownAZ, Clock3, AlertTriangle
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useAuth } from "@/lib/auth-context"
import { format, differenceInYears, parseISO, isValid } from "date-fns"
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet"
import { cn } from "@/lib/utils"
import { FOCO, Kpi } from "@/components/central-dashboards/ui"
import { Grade, Bloco, BarraFerramentas, ICONES, POPUP } from "@/components/pagina"
import { Listagem, BotaoOcupado, useDestaque } from "@/components/listagem"

import { avisar, confirmar } from "@/lib/feedback"

const POR_PAGINA = 25
type Filtro = "todos" | "sem_municipio" | "sem_cpf" | "sem_sus"
const ROTULO_FILTRO = { todos: "todos", sem_municipio: "sem município", sem_cpf: "sem CPF", sem_sus: "sem cartão SUS" }
const VAZIO = (campo: string) => `${campo}.is.null,${campo}.eq.`

export default function PacientesTab() {
  const [patients, setPatients] = useState<any[]>([])
  const [examAppointments, setExamAppointments] = useState<any[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [isLoading, setIsLoading] = useState(false)
  const [erroCarga, setErroCarga] = useState(false)
  const [searchTerm, setSearchTerm] = useState("")
  const [termo, setTermo] = useState("")        // busca já "assentada": uma requisição por pausa, não por tecla
  const [pagina, setPagina] = useState(0)
  const [recarga, setRecarga] = useState(0)
  const [filtro, setFiltro] = useState<Filtro>("todos")
  const [ordem, setOrdem] = useState<"az" | "recentes">("az")
  const [contagens, setContagens] = useState({ total: 0, semMun: 0, semCpf: 0, semSus: 0 })
  const [isEditing, setIsEditing] = useState(false)
  const [selectedPatient, setSelectedPatient] = useState<any>(null)
  const [isSaving, setIsSaving] = useState(false)

  const [excluindo, setExcluindo] = useState<string | null>(null)
  const [tentou, setTentou] = useState(false)
  const [destaque, destacar] = useDestaque()
  const [detalheId, setDetalheId] = useState<string | null>(null)

  const { user } = useAuth()
  const supabase = useMemo(() => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!), [])

  useEffect(() => { const t = setTimeout(() => setTermo(searchTerm), 400); return () => clearTimeout(t) }, [searchTerm])
  useEffect(() => { setPagina(0) }, [termo, filtro, ordem])

  // Qualidade do cadastro: quantos pacientes estão sem município, CPF ou cartão SUS
  useEffect(() => {
    let vivo = true
    ;(async () => {
      const cont = (f?: (q: any) => any) => { const q = supabase.from("master_patients").select("id", { count: "exact", head: true }); return (f ? f(q) : q).then((r: any) => r.count ?? 0) }
      const [total, semMun, semCpf, semSus] = await Promise.all([
        cont(), cont(q => q.or(VAZIO("municipio"))), cont(q => q.or(VAZIO("cpf"))), cont(q => q.or(VAZIO("sus"))),
      ])
      if (vivo) setContagens({ total, semMun, semCpf, semSus })
    })()
    return () => { vivo = false }
  }, [recarga, supabase])

  // Só a página atual vem do banco (busca, contagem e ordem feitas no servidor)
  useEffect(() => {
    let vivo = true
    const carregar = async () => {
      setIsLoading(true)
      setErroCarga(false)
      try {
        let query = supabase.from("master_patients").select("*", { count: "exact" })
        query = ordem === "recentes" ? query.order("ultima_atualizacao_em", { ascending: false, nullsFirst: false }).order("full_name") : query.order("full_name")
        if (filtro === "sem_municipio") query = query.or(VAZIO("municipio"))
        if (filtro === "sem_cpf") query = query.or(VAZIO("cpf"))
        if (filtro === "sem_sus") query = query.or(VAZIO("sus"))
        const s = termo.trim().replace(/[,()%*\\]/g, " ").replace(/\s+/g, " ")
        if (s) {
          const filtros = [`full_name.ilike.%${s}%`, `cpf.ilike.%${s}%`, `sus.ilike.%${s}%`]
          const dig = s.replace(/\D/g, "")
          if (dig.length >= 3) { const padrao = dig.split("").join("%"); filtros.push(`cpf.ilike.%${padrao}%`, `sus.ilike.%${padrao}%`) }
          query = query.or(filtros.join(","))
        }
        const de = pagina * POR_PAGINA
        const { data: mPatients, count, error: pError } = await query.range(de, de + POR_PAGINA - 1)
        if (pError) throw pError
        if (!vivo) return
        if ((mPatients || []).length === 0 && pagina > 0) { setPagina(pagina - 1); return }

        // Agendamentos só dos pacientes exibidos, para identificar quem veio do SISREG
        let appointments: any[] = []
        if (mPatients && mPatients.length > 0) {
          const patientSus = mPatients.map(p => p.sus).filter(Boolean)
          const patientCpfs = mPatients.map(p => p.cpf).filter(Boolean)
          if (patientSus.length > 0 || patientCpfs.length > 0) {
            const filterParts = []
            if (patientSus.length > 0) filterParts.push(`sus.in.(${patientSus.map(x => `"${x}"`).join(',')})`)
            if (patientCpfs.length > 0) filterParts.push(`cpf.in.(${patientCpfs.map(c => `"${c}"`).join(',')})`)
            const { data } = await supabase.from("exam_appointments").select("sus, cpf, chave_sisreg").not("chave_sisreg", "is", null).or(filterParts.join(','))
            appointments = data || []
          }
        }
        if (!vivo) return
        setExamAppointments(appointments)
        setPatients(mPatients || [])
        setTotalCount(count ?? 0)
      } catch (e) {
        console.error(e)
        if (vivo) setErroCarga(true)
      } finally {
        if (vivo) setIsLoading(false)
      }
    }
    carregar()
    return () => { vivo = false }
  }, [termo, pagina, recarga, filtro, ordem, supabase])

  const sisregMap = useMemo(() => {
    const map: Record<string, boolean> = {}
    examAppointments.forEach(a => {
      if (a.chave_sisreg) {
        if (a.sus) map[a.sus] = true
        if (a.cpf) map[a.cpf] = true
      }
    })
    return map
  }, [examAppointments])

  const idadeDe = (d?: string | null) => {
    if (!d) return null
    const dt = parseISO(d.slice(0, 10))
    return isValid(dt) ? differenceInYears(new Date(), dt) : null
  }

  const handleEdit = (patient: any) => {
    setSelectedPatient({ ...patient })
    setTentou(false)
    setIsEditing(true)
  }

  const handleDelete = async (id: string, name: string) => {
    if (!(await confirmar(`Deseja realmente excluir o paciente ${name}? Esta ação não pode ser desfeita e removerá o vínculo em outros módulos.`))) return

    setExcluindo(id)
    try {
      const { error } = await supabase.from("master_patients").delete().eq("id", id)
      if (error) throw error
      avisar("Paciente removido com sucesso.")
      setRecarga(n => n + 1)
    } catch (e: any) {
      avisar(`Erro ao excluir: ${e.message}`)
    } finally {
      setExcluindo(null)
    }
  }

  const savePatient = async () => {
    if (!selectedPatient || isSaving) return
    setTentou(true)
    if (!selectedPatient.full_name?.trim()) return
    setIsSaving(true)
    try {
      const oldPatient = patients.find(p => p.id === selectedPatient.id)

      // 1. Atualizar no Master Patients
      const { error: pError } = await supabase
        .from("master_patients")
        .update({
          full_name: selectedPatient.full_name.toUpperCase(),
          cpf: selectedPatient.cpf || null,
          sus: selectedPatient.sus || null,
          data_nascimento: selectedPatient.data_nascimento || null,
          estado: selectedPatient.estado || "MA",
          municipio: selectedPatient.municipio || null,
          ultima_atualizacao_em: new Date().toISOString()
        })
        .eq("id", selectedPatient.id)

      if (pError) throw pError

      // 2. Sincronizar com Exam Appointments (Onde o paciente estiver presente)
      // O usuário solicitou: "alterando esses dados, todos os dados onde ele esta presente ou sendo mostrado, também é alterado"
      const updateData: any = {
        patient_name: selectedPatient.full_name.toUpperCase(),
        cpf: selectedPatient.cpf || null,
        sus: selectedPatient.sus || null,
        municipio: selectedPatient.municipio || null,
        estado: selectedPatient.estado || "MA"
      }

      // Atualiza agendamentos de exames usando CPF ou SUS antigo para localizar
      const { error: aError } = await supabase
        .from("exam_appointments")
        .update(updateData)
        .or(`cpf.eq.${oldPatient.cpf || 'none'},sus.eq.${oldPatient.sus || 'none'}`)

      if (aError) console.error("Erro ao sincronizar agendamentos:", aError)

      avisar("Paciente e registros vinculados atualizados com sucesso!")
      setIsEditing(false)
      destacar(selectedPatient.id)
      setRecarga(n => n + 1)
    } catch (e: any) {
      avisar(`Erro ao salvar: ${e.message}`)
    } finally {
      setIsSaving(false)
    }
  }

  const detalhe = patients.find(p => p.id === detalheId) || null
  const falta = (texto: string) => <span className="inline-flex items-center gap-1 text-amber-700 text-xs font-medium"><AlertTriangle aria-hidden className="h-3.5 w-3.5" />{texto}</span>
  const nascDe = (d?: string | null) => d ? format(parseISO(d.slice(0, 10)), 'dd/MM/yyyy') : null
  const origemSelo = (p: any) => {
    const isSisreg = sisregMap[p.sus] || (p.cpf && sisregMap[p.cpf])
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-xs font-medium text-secondary-foreground">
        {isSisreg ? <Globe aria-hidden className="h-3.5 w-3.5" /> : <User aria-hidden className="h-3.5 w-3.5" />}{isSisreg ? "SISREG" : "Local"}
      </span>
    )
  }

  return (
    <div className="space-y-4 pb-12">
      {/* TOPO em uma linha: título, números (cada um filtra a lista) e Atualizar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 max-[1365px]:mr-auto">
          <h1 className="text-2xl font-semibold tracking-tight leading-tight text-foreground">Pacientes</h1>
          <p className="text-sm text-muted-foreground">Cadastro e qualidade dos dados</p>
        </div>
        {!erroCarga && <FaixaStatus titulo="Qualidade dos cadastros" className="min-w-0 flex-1 max-[1365px]:order-last max-[1365px]:basis-full" itens={([
          { r: "Pacientes cadastrados", v: contagens.total, icon: Users, f: "todos" as Filtro },
          { r: "Sem município", v: contagens.semMun, icon: MapPinOff, f: "sem_municipio" as Filtro },
          { r: "Sem CPF", v: contagens.semCpf, icon: IdCard, f: "sem_cpf" as Filtro },
          { r: "Sem cartão SUS", v: contagens.semSus, icon: CreditCard, f: "sem_sus" as Filtro },
        ]).map(k => ({ rotulo: k.r, valor: k.v.toLocaleString("pt-BR"), icon: k.icon, ativo: filtro === k.f, detalhe: filtro === k.f ? "filtro ativo" : "clique para filtrar", onClick: () => setFiltro(filtro === k.f && k.f !== "todos" ? "todos" : k.f) }))} />}
        <Button variant="outline" onClick={() => setRecarga(n => n + 1)} disabled={isLoading} className="h-10 rounded-full border-input gap-2">
          <RefreshCw aria-hidden className={cn("h-4 w-4", isLoading && "animate-spin")} /> Atualizar
        </Button>
      </div>

      {!erroCarga && (filtro !== "todos" || termo) && (
        <p className="text-xs text-muted-foreground px-1">
          <b className="text-foreground tabular-nums">{totalCount.toLocaleString("pt-BR")}</b> {totalCount === 1 ? "resultado" : "resultados"}
          {filtro !== "todos" && <> · filtro: <b className="text-foreground">{filtro === "sem_municipio" ? "sem município" : filtro === "sem_cpf" ? "sem CPF" : "sem cartão SUS"}</b> <button type="button" onClick={() => setFiltro("todos")} className={cn("ml-1 underline rounded-sm hover:text-foreground", FOCO)}>limpar</button></>}
        </p>
      )}

      {/* LISTA + DETALHE */}
      <Grade>
        <Bloco largura={12}>
          <Cartao icon={ICONES.pacientes} titulo="Cadastros"
            acoes={<BuscaPilula rotulo="Buscar paciente" placeholder="Nome, CPF ou cartão SUS" valor={searchTerm} onChange={setSearchTerm} className="sm:max-w-sm" />}
            filtros={([["az", "A–Z", ArrowDownAZ], ["recentes", "Atualizados", Clock3]] as const).map(([id, rot, Ic]) => (
              <Pilula key={id} ativa={ordem === id} onClick={() => setOrdem(id)}><Ic aria-hidden className="h-4 w-4" /> {rot}</Pilula>
            ))}>
          <Listagem<any>
            className={LISTA_NO_CARTAO}
            rotulo="Pacientes"
            itens={patients}
            chave={p => p.id}
            nome={p => p.full_name}
            meta={p => p.data_nascimento
              ? `Nasc. ${nascDe(p.data_nascimento)}${idadeDe(p.data_nascimento) !== null ? ` (${idadeDe(p.data_nascimento)} anos)` : ""}`
              : "Nascimento não informado"}
            colunas={[
              { id: "cpf", titulo: "CPF", celula: p => p.cpf ? maskCPF(p.cpf) : falta("sem CPF") },
              { id: "sus", titulo: "Cartão SUS", prioridade: 2, celula: p => p.sus ? maskCNS(p.sus) : falta("sem SUS") },
              { id: "municipio", titulo: "Município", celula: p => p.municipio ? `${p.municipio} · ${p.estado || "MA"}` : falta("sem município") },
              { id: "origem", titulo: "Origem", prioridade: 3, celula: p => origemSelo(p) },
            ]}
            acoes={p => [
              { rotulo: "Editar", icon: ICONES.editar, onClick: () => handleEdit(p), desabilitado: !!excluindo },
              { rotulo: "Excluir", icon: ICONES.excluir, perigo: true, onClick: () => handleDelete(p.id, p.full_name), ocupado: excluindo === p.id, desabilitado: !!excluindo },
            ]}
            onAbrir={p => setDetalheId(p.id)}
            selecionado={detalheId}
            destaque={destaque}
            paginacao={{ pagina: pagina + 1, porPagina: POR_PAGINA, total: totalCount, onPagina: n => setPagina(n - 1) }}
            carregando={isLoading}
            erro={erroCarga}
            onTentarNovamente={() => setRecarga(n => n + 1)}
            vazio={{
              titulo: "Nenhum paciente encontrado",
              dica: "Confira a grafia ou busque pelo CPF.",
              filtros: [...(filtro !== "todos" ? [`Filtro: ${ROTULO_FILTRO[filtro]}`] : []), ...(termo ? [`Busca: ${termo}`] : [])],
              acao: filtro !== "todos" || termo ? { rotulo: "Limpar filtros", onClick: () => { setFiltro("todos"); setSearchTerm("") } } : undefined,
            }}
          />
          </Cartao>
        </Bloco>
      </Grade>

      {/* DETALHE DO CADASTRO EM TELA INTEIRA */}
      <Sheet open={!!detalhe} onOpenChange={aberto => !aberto && setDetalheId(null)}>
        <SheetContent side="right" className={POPUP}>
          <div className="py-3 pr-12 border-b shrink-0">
            <SheetTitle className="text-xl font-semibold leading-tight">{detalhe?.full_name}</SheetTitle>
            <SheetDescription className="text-sm">Dados do cadastro</SheetDescription>
          </div>
          {detalhe && (
            <>
              <section className="min-h-0 overflow-y-auto">
                <div className="px-6 py-4 space-y-3">
                  {origemSelo(detalhe)}
                  <dl className="grid sm:grid-cols-2 gap-3 text-sm">
                    {([
                      ["Nascimento", nascDe(detalhe.data_nascimento) && `${nascDe(detalhe.data_nascimento)}${idadeDe(detalhe.data_nascimento) !== null ? ` (${idadeDe(detalhe.data_nascimento)} anos)` : ""}`],
                      ["CPF", detalhe.cpf ? maskCPF(detalhe.cpf) : null],
                      ["Cartão SUS", detalhe.sus ? maskCNS(detalhe.sus) : null],
                      ["Município", detalhe.municipio ? `${detalhe.municipio} · ${detalhe.estado || "MA"}` : null],
                    ] as const).map(([r, v]) => (
                      <div key={r} className="bg-card rounded-2xl border border-border/60 p-4">
                        <dt className="text-xs text-muted-foreground">{r}</dt>
                        <dd className={cn("text-base font-semibold break-words", !v && "text-amber-700")}>{v || "Não informado"}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </section>
              <div className="pb-3 shrink-0 flex justify-end gap-3">
                <Button variant="outline" onClick={() => setDetalheId(null)} className="h-10 rounded-lg border-input">Fechar</Button>
                <Button onClick={() => { setDetalheId(null); handleEdit(detalhe) }} className="h-10 rounded-lg"><Edit3 aria-hidden /> Editar paciente</Button>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* EDIÇÃO */}
      <Sheet open={isEditing} onOpenChange={aberto => !isSaving && setIsEditing(aberto)}>
        <SheetContent side="right" className={POPUP}>
          {/* Header */}
          <div className="py-3 pr-12 border-b shrink-0">
            <SheetTitle className="flex items-center gap-2 text-xl font-semibold"><UserCircle aria-hidden className="h-5 w-5 text-muted-foreground" />Editar paciente</SheetTitle>
            <SheetDescription className="sr-only">Altere os dados cadastrais do paciente</SheetDescription>
            <p className="mt-0.5 text-sm text-muted-foreground truncate">{selectedPatient?.full_name}</p>
          </div>

          {/* Form */}
          <section className="min-h-0 overflow-y-auto">
            <div className="px-6 py-3">
              <div className="bg-card rounded-2xl border border-border/60 p-4 grid md:grid-cols-6 gap-3 items-start">
            <div className="space-y-1.5 md:col-span-4">
              <Label htmlFor="pac-nome" className="text-sm font-medium text-secondary-foreground">Nome completo do paciente</Label>
              <Input
                id="pac-nome"
                aria-invalid={tentou && !selectedPatient?.full_name?.trim()}
                aria-describedby={tentou && !selectedPatient?.full_name?.trim() ? "erro-nome" : undefined}
                value={selectedPatient?.full_name || ""}
                onChange={e => setSelectedPatient({ ...selectedPatient, full_name: e.target.value.toUpperCase() })}
                className="h-10 bg-card rounded-lg text-sm uppercase"
              />
              {tentou && !selectedPatient?.full_name?.trim() && <p id="erro-nome" role="alert" className="text-sm font-medium text-destructive">Informe o nome do paciente.</p>}
            </div>

            <div className="contents">
              <div className="space-y-1.5 md:col-span-3 md:order-3">
                <Label htmlFor="pac-cpf" className="text-sm font-medium text-secondary-foreground">CPF</Label>
                <Input
                  id="pac-cpf"
                  value={selectedPatient?.cpf || ""}
                  inputMode="numeric"
                  onChange={e => setSelectedPatient({ ...selectedPatient, cpf: maskCPF(e.target.value) })}
                  className="h-10 bg-card rounded-lg text-sm tabular-nums"
                  placeholder="000.000.000-00"
                />
                {!!soDigitos(selectedPatient?.cpf || "") && soDigitos(selectedPatient?.cpf || "").length < 11 && <p className="text-xs text-amber-800">CPF incompleto: são 11 dígitos.</p>}
              </div>
              <div className="space-y-1.5 md:col-span-3 md:order-3">
                <Label htmlFor="pac-sus" className="text-sm font-medium text-secondary-foreground">Cartão SUS</Label>
                <Input
                  id="pac-sus"
                  value={maskCNS(selectedPatient?.sus)}
                  inputMode="numeric"
                  onChange={e => setSelectedPatient({ ...selectedPatient, sus: soDigitos(e.target.value).slice(0, 15) })}
                  className="h-10 bg-card rounded-lg text-sm tabular-nums"
                  placeholder="000 0000 0000 0000"
                />
                {!!soDigitos(selectedPatient?.sus || "") && soDigitos(selectedPatient?.sus || "").length < 15 && <p className="text-xs text-amber-800">Cartão SUS incompleto: são 15 dígitos.</p>}
              </div>
            </div>

            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor="pac-nasc" className="text-sm font-medium text-secondary-foreground">Data de nascimento</Label>
              <Input
                id="pac-nasc"
                type="date"
                value={selectedPatient?.data_nascimento || ""}
                onChange={e => setSelectedPatient({ ...selectedPatient, data_nascimento: e.target.value })}
                className="h-10 bg-card rounded-lg text-sm"
              />
            </div>

            <div className="space-y-1.5 md:col-span-6 md:order-4">
              <Label htmlFor="pac-mun" className="text-sm font-medium text-secondary-foreground">Município de residência</Label>
              <Input
                id="pac-mun"
                value={selectedPatient?.municipio || ""}
                onChange={e => setSelectedPatient({ ...selectedPatient, municipio: e.target.value.toUpperCase() })}
                placeholder="EX: IMPERATRIZ"
                className="h-10 bg-card rounded-lg text-sm uppercase"
              />
            </div>

            <div className="p-3 bg-muted rounded-lg md:col-span-6 md:order-5">
              <p className="text-xs text-muted-foreground">ID no sistema</p>
              <p className="text-xs font-mono truncate">{selectedPatient?.id}</p>
            </div>
              </div>
            </div>
          </section>

          {/* Footer */}
          <div className="pb-3 shrink-0 flex justify-end gap-3">
            <Button variant="outline" onClick={() => setIsEditing(false)} disabled={isSaving} className="h-10 rounded-lg border-input">
              Descartar
            </Button>
            <BotaoOcupado onClick={savePatient} ocupado={isSaving} className="h-10 rounded-lg">
              <Save aria-hidden className="h-4 w-4" />Salvar alterações
            </BotaoOcupado>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}
