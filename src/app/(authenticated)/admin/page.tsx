"use client"

import { useState, useEffect, useMemo } from "react"
import { useAuth } from "@/lib/auth-context"
import { createClient } from "@/lib/supabase/client"
import { users as initialUsers, type User } from "@/lib/data"
import { AddReceptionistModal } from "@/components/add-receptionist-modal"
import { AddDoctorModal } from "@/components/add-doctor-modal"
import { EditReceptionistModal } from "@/components/edit-receptionist-modal"
import { EditDoctorModal } from "@/components/edit-doctor-modal"
import { EditProcedenciaModal } from "@/components/edit-procedencia-modal"
import { ExportPDFModal } from "@/components/export-pdf-modal"
import { ExportCSVModal } from "@/components/export-csv-modal"
import { ImportCSVModal } from "@/components/import-csv-modal"
import { LogoUploadSection } from "@/components/logo-upload-section"
import { PainelImagemSection } from "@/components/painel-imagem-section"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Users,
  Shield,
  Database,
  FileSpreadsheet,
  UserCog,
  Activity,
  AlertTriangle,
  Stethoscope,
  Trash2,
  Baby,
  Home,
  Building2,
  Clock,
  Plus,
  CalendarDays,
  LayoutDashboard,
  Settings,
  Cog,
  FlaskConical,
} from "lucide-react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useRouter } from "next/navigation"
import { DoctorSlotsManager } from "@/components/doctor-slots-manager"
import { AdminDashboard, chaveNome } from "@/components/admin-dashboard"
import { Search, X, ChevronRight, Monitor, ImageIcon } from "lucide-react"
import { cn } from "@/lib/utils"

import { avisar, confirmar } from "@/lib/feedback"
export default function AdminPage() {
  const {
    user,
    patients,
    doctors,
    removeDoctor,
    receptionists,
    removeReceptionist,
    procedencias,
    removeProcedencia,
    visitingHours,
    updateVisitingHours,
    addProcedencia,
    consultations,
  } = useAuth()
  const router = useRouter()

  const [usersList, setUsersList] = useState<User[]>(initialUsers)
  const [hoursForm, setHoursForm] = useState({
    enfermaria: "",
    uti: "",
    trocas_acompanhantes: "",
  })
  const [newProcedenciaName, setNewProcedenciaName] = useState("")
  const [addingProcedencia, setAddingProcedencia] = useState(false)

  // Exam Config State
  const [procedures, setProcedures] = useState<string[]>([])
  const [examTypes, setExamTypes] = useState<{ procedure: string, name: string }[]>([])
  const [newProcName, setNewProcName] = useState("")
  const [newExamTypeProc, setNewExamTypeProc] = useState("")
  const [newExamTypeName, setNewExamTypeName] = useState("")

  // Navegação e filtros das abas
  const [aba, setAba] = useState("dashboard")
  const [buscaRecep, setBuscaRecep] = useState("")
  const [buscaMedico, setBuscaMedico] = useState("")
  const [buscaUnidade, setBuscaUnidade] = useState("")

  useEffect(() => {
    const storedUsers = localStorage.getItem("hto_users")
    if (storedUsers) {
      setUsersList(JSON.parse(storedUsers))
    }
  }, [])

  useEffect(() => {
    if (visitingHours) {
      setHoursForm({
        enfermaria: visitingHours.enfermaria || "",
        uti: visitingHours.uti || "",
        trocas_acompanhantes: visitingHours.trocas_acompanhantes || "",
      })
    }
  }, [visitingHours])

  useEffect(() => {
    if (user && user.role !== "admin") {
      router.push("/dashboard")
    } else {
      loadExamConfigs()
    }
  }, [user, router])

  // Aba Exames: o procedimento selecionado na lista é o que recebe os novos tipos
  useEffect(() => {
    if (procedures.length && (!newExamTypeProc || !procedures.includes(newExamTypeProc))) {
      setNewExamTypeProc(procedures[0])
    }
  }, [procedures, newExamTypeProc])

  const supabase = useMemo(() => createClient(), [])

  const loadExamConfigs = async () => {
    try {
      const { data: procs } = await supabase.from("exam_procedures_list").select("*")
      const { data: types } = await supabase.from("exam_types_list").select("*")
      
      if (procs) setProcedures(procs.map((p: any) => p.name))
      if (types) setExamTypes(types.map((t: any) => ({ procedure: t.procedure_name, name: t.name })))
    } catch (e) {
       console.error(e)
    }
  }

  const handleAddProc = async () => {
    if (!newProcName.trim()) return
    await supabase.from("exam_procedures_list").insert([{ name: newProcName.trim() }])
    setNewProcName("")
    loadExamConfigs()
  }

  const handleDeleteProc = async (name: string) => {
    if (!(await confirmar(`Remover procedimento "${name}"?`))) return
    await supabase.from("exam_procedures_list").delete().eq("name", name)
    loadExamConfigs()
  }

  const handleAddExamType = async () => {
    if (!newExamTypeProc || !newExamTypeName.trim()) return
    await supabase.from("exam_types_list").insert([{ procedure_name: newExamTypeProc, name: newExamTypeName.trim() }])
    setNewExamTypeName("")
    loadExamConfigs()
  }

  const handleDeleteExamType = async (proc: string, name: string) => {
    if (!(await confirmar(`Remover tipo "${name}" de "${proc}"?`))) return
    await supabase.from("exam_types_list").delete().eq("procedure_name", proc).eq("name", name)
    loadExamConfigs()
  }

  const stats = useMemo(() => {
    const receptionistStats: Record<string, number> = {}
    const cityStats: Record<string, number> = {}

    let childrenCount = 0
    let residenciaCount = 0

    patients.forEach((p) => {
      // Chave sem acento/espaços extras: "Ana Amélia" e "ANA AMELIA" contam juntas
      const rec = chaveNome(p.recepcionista)
      receptionistStats[rec] = (receptionistStats[rec] || 0) + 1

      const city = p.cidadeOrigem?.toUpperCase() || "NÃO INFORMADO"
      cityStats[city] = (cityStats[city] || 0) + 1

      const age = Number.parseInt(p.idade) || 0
      if (age >= 0 && age <= 13) childrenCount++

      if (
        p.isResidencia ||
        p.procedencia?.toUpperCase() === "RESIDÊNCIA" ||
        p.procedencia?.toUpperCase() === "RESIDENCIA"
      ) {
        residenciaCount++
      }
    })

    return {
      totalPatients: patients.length,
      receptionistStats,
      cityStats,
      childrenCount,
      residenciaCount,
    }
  }, [patients])

  if (!user || user.role !== "admin") {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Card className="max-w-md shadow-card-hover border-border/50 bg-card/80 backdrop-blur-sm rounded-2xl">
          <CardContent className="pt-8 pb-8 text-center">
            <div className="w-16 h-16 rounded-2xl bg-destructive/10 flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="h-8 w-8 text-destructive" />
            </div>
            <h2 className="text-xl font-bold text-foreground mb-2">Acesso Negado</h2>
            <p className="text-muted-foreground">Você não tem permissão para acessar esta página.</p>
          </CardContent>
        </Card>
      </div>
    )
  }

  const handleRemoveDoctor = async (doctorId: string) => {
    if (doctorId === "1") return
    const doc = doctors.find((d) => d.id === doctorId)
    if (!(await confirmar(`Excluir o médico ${doc?.name ?? ""}?`))) return
    await removeDoctor(doctorId)
  }

  const handleRemoveReceptionist = async (receptionistId: string) => {
    const rec = receptionists.find((r) => r.id === receptionistId)
    if (!(await confirmar(`Excluir a recepcionista ${rec?.name ?? ""}? Ela perde o acesso ao sistema.`))) return
    await removeReceptionist(receptionistId)
    const receptionist = receptionists.find((r) => r.id === receptionistId)
    if (receptionist) {
      const updatedUsers = usersList.filter((u) => u.username !== receptionist.username)
      setUsersList(updatedUsers)
      localStorage.setItem("hto_users", JSON.stringify(updatedUsers))
    }
  }

  const handleRemoveProcedencia = async (procedenciaId: string) => {
    if (await confirmar("Tem certeza que deseja excluir esta unidade?")) {
      await removeProcedencia(procedenciaId)
    }
  }

  const handleUpdateVisitingHours = async () => {
    await updateVisitingHours(hoursForm)
    avisar("Horários de visita atualizados com sucesso!")
  }

  const handleAddProcedencia = async () => {
    if (!newProcedenciaName.trim()) return

    setAddingProcedencia(true)
    try {
      await addProcedencia(newProcedenciaName)
      setNewProcedenciaName("")
      avisar("Unidade cadastrada com sucesso!")
    } catch (error) {
      avisar("Erro ao cadastrar unidade")
    } finally {
      setAddingProcedencia(false)
    }
  }

  const termoRecep = chaveNome(buscaRecep)
  const recepFiltradas = buscaRecep.trim()
    ? receptionists.filter((r) => chaveNome(r.name).includes(termoRecep) || chaveNome(r.username).includes(termoRecep))
    : receptionists
  const termoMedico = chaveNome(buscaMedico)
  const medicosFiltrados = buscaMedico.trim()
    ? doctors.filter((d) => chaveNome(d.name).includes(termoMedico) || chaveNome(d.specialty).includes(termoMedico))
    : doctors
  const termoUnidade = chaveNome(buscaUnidade)
  const unidadesFiltradas = [...procedencias]
    .sort((a, b) => a.name.localeCompare(b.name))
    .filter((p) => !buscaUnidade.trim() || chaveNome(p.name).includes(termoUnidade))
  const tiposDoProc = examTypes.filter((t) => t.procedure === newExamTypeProc)

  const ABAS = [
    { value: "dashboard", label: "Dashboard", icone: LayoutDashboard },
    { value: "team", label: "Equipe", icone: Users, total: receptionists.length + doctors.length },
    { value: "flow", label: "Fluxo", icone: Activity },
    { value: "exams", label: "Exames", icone: FlaskConical, total: procedures.length },
    { value: "system", label: "Sistema", icone: Settings },
  ]

  return (
    <div className="space-y-6 animate-in fade-in duration-700 ease-out pb-20">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-3xl md:text-4xl font-bold font-space tracking-tight gradient-text">Administração</h1>
          <p className="text-muted-foreground font-medium">Configurações globais e gerenciamento do sistema</p>
        </div>
        <div className="inline-flex items-center gap-2 self-start md:self-auto px-3 py-1.5 rounded-full bg-primary/10 text-primary text-xs font-bold">
          <Shield className="h-3.5 w-3.5" />
          Modo administrador
        </div>
      </div>

      <Tabs value={aba} onValueChange={setAba} className="space-y-6">
        <div className="sticky top-0 z-20 -mx-1 px-1 py-1 bg-background/80 backdrop-blur-md">
          <TabsList className="w-full sm:w-auto h-auto p-1 rounded-2xl bg-card border border-border/60 shadow-sm flex overflow-x-auto justify-start gap-1">
            {ABAS.map(({ value, label, icone: Icone, total }) => (
              <TabsTrigger
                key={value}
                value={value}
                className="shrink-0 h-10 rounded-xl px-4 gap-2 text-sm font-semibold text-muted-foreground data-[state=active]:bg-primary data-[state=active]:text-white data-[state=active]:shadow-sm hover:text-foreground transition-all"
              >
                <Icone className="h-4 w-4" />
                {label}
                {total !== undefined && (
                  <span className="ml-0.5 min-w-5 h-5 px-1.5 rounded-full bg-black/5 text-[11px] leading-5 tabular-nums [[data-state=active]_&]:bg-white/20">
                    {total}
                  </span>
                )}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        {/* ===================== DASHBOARD ===================== */}
        <TabsContent value="dashboard" className="animate-in fade-in slide-in-from-bottom-2 duration-300">
          <AdminDashboard onAbrirEquipe={() => setAba("team")} />
        </TabsContent>

        {/* ===================== EQUIPE ===================== */}
        <TabsContent value="team" className="animate-in fade-in slide-in-from-bottom-2 duration-300">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
            <Painel
              icone={UserCog}
              titulo="Recepcionistas"
              descricao={`${receptionists.length} com acesso ao sistema`}
              acao={<AddReceptionistModal />}
            >
              <Busca valor={buscaRecep} onChange={setBuscaRecep} placeholder="Buscar por nome ou usuário" />
              <ul className="divide-y divide-border/40 max-h-[560px] overflow-y-auto custom-scrollbar">
                {!buscaRecep.trim() && (
                  <Linha
                    sigla="AD"
                    destaque
                    nome="Administrador"
                    detalhe="admin"
                    lado={<Badge className="bg-primary/10 text-primary border-0 text-[10px] font-bold">Sistema</Badge>}
                  />
                )}
                {recepFiltradas.map((r) => (
                  <Linha
                    key={r.id}
                    sigla={iniciais(r.name)}
                    nome={r.name}
                    detalhe={r.username}
                    lado={
                      <span className="text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                        <span className="font-bold text-foreground">{stats.receptionistStats[chaveNome(r.name)] || 0}</span> registros
                      </span>
                    }
                    acoes={
                      <>
                        <EditReceptionistModal receptionist={r} />
                        <BotaoExcluir onClick={() => handleRemoveReceptionist(r.id)} rotulo={`Excluir ${r.name}`} />
                      </>
                    }
                  />
                ))}
                {recepFiltradas.length === 0 && <Vazio texto="Nenhuma recepcionista encontrada." />}
              </ul>
            </Painel>

            <Painel
              icone={Stethoscope}
              titulo="Corpo clínico"
              descricao={`${doctors.length} médicos cadastrados`}
              acao={<AddDoctorModal />}
            >
              <Busca valor={buscaMedico} onChange={setBuscaMedico} placeholder="Buscar por nome ou especialidade" />
              <ul className="divide-y divide-border/40 max-h-[560px] overflow-y-auto custom-scrollbar">
                {medicosFiltrados.map((doc) => (
                  <Linha
                    key={doc.id}
                    sigla={iniciais(doc.name.replace(/^(DR|DRA)\.?\s+/i, ""))}
                    cor="emerald"
                    nome={doc.name}
                    lado={
                      doc.specialty ? (
                        <Badge variant="outline" className="rounded-lg bg-emerald-50/60 border-emerald-100 text-emerald-700 text-[10px] font-bold uppercase whitespace-nowrap">
                          {doc.specialty}
                        </Badge>
                      ) : null
                    }
                    acoes={
                      <>
                        <EditDoctorModal doctor={doc} />
                        {doc.id !== "1" && <BotaoExcluir onClick={() => handleRemoveDoctor(doc.id)} rotulo={`Excluir ${doc.name}`} />}
                      </>
                    }
                  />
                ))}
                {medicosFiltrados.length === 0 && <Vazio texto="Nenhum médico encontrado." />}
              </ul>
            </Painel>
          </div>
        </TabsContent>

        {/* ===================== FLUXO ===================== */}
        <TabsContent value="flow" className="animate-in fade-in slide-in-from-bottom-2 duration-300">
          <div className="grid grid-cols-1 xl:grid-cols-5 gap-4 items-start">
            <div className="xl:col-span-3">
              <DoctorSlotsManager />
            </div>

            <div className="xl:col-span-2 space-y-4">
              <Painel icone={Building2} titulo="Unidades de procedência" descricao={`${procedencias.length} origens de pacientes`}>
                <div className="p-4 pb-0 flex gap-2">
                  <Input
                    placeholder="Nome da nova unidade"
                    value={newProcedenciaName}
                    onChange={(e) => setNewProcedenciaName(e.target.value)}
                    className="h-10 rounded-xl"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault()
                        handleAddProcedencia()
                      }
                    }}
                  />
                  <Button onClick={handleAddProcedencia} disabled={addingProcedencia || !newProcedenciaName.trim()} className="h-10 rounded-xl font-semibold shrink-0">
                    <Plus className="h-4 w-4 mr-1" />
                    Adicionar
                  </Button>
                </div>
                <Busca valor={buscaUnidade} onChange={setBuscaUnidade} placeholder="Filtrar unidades" />
                <ul className="divide-y divide-border/40 max-h-[340px] overflow-y-auto custom-scrollbar">
                  {unidadesFiltradas.map((proc) => (
                    <Linha
                      key={proc.id}
                      nome={proc.name}
                      compacta
                      acoes={
                        <>
                          <EditProcedenciaModal procedencia={proc} />
                          <BotaoExcluir onClick={() => handleRemoveProcedencia(proc.id)} rotulo={`Excluir ${proc.name}`} />
                        </>
                      }
                    />
                  ))}
                  {unidadesFiltradas.length === 0 && (
                    <Vazio texto={procedencias.length === 0 ? "Nenhuma unidade cadastrada." : "Nenhuma unidade encontrada."} />
                  )}
                </ul>
              </Painel>

              <Painel icone={Clock} titulo="Horários de visita" descricao="Exibidos na ficha de internação">
                <div className="p-5 space-y-4">
                  {[
                    { id: "enfermaria", rotulo: "Enfermaria", ex: "Ex: 14h às 16h e 18h às 20h", campo: "enfermaria" as const },
                    { id: "uti", rotulo: "UTI", ex: "Ex: 10h às 11h e 16h às 17h", campo: "uti" as const },
                    { id: "trocas", rotulo: "Trocas de acompanhantes", ex: "Ex: 8h, 14h e 20h", campo: "trocas_acompanhantes" as const },
                  ].map((f) => (
                    <div key={f.id} className="space-y-1.5">
                      <Label htmlFor={f.id} className="text-xs font-semibold text-muted-foreground">{f.rotulo}</Label>
                      <Input
                        id={f.id}
                        placeholder={f.ex}
                        value={hoursForm[f.campo]}
                        onChange={(e) => setHoursForm({ ...hoursForm, [f.campo]: e.target.value })}
                        className="h-10 rounded-xl"
                      />
                    </div>
                  ))}
                  <Button onClick={handleUpdateVisitingHours} className="w-full h-11 rounded-xl font-semibold">
                    Salvar horários
                  </Button>
                </div>
              </Painel>
            </div>
          </div>
        </TabsContent>

        {/* ===================== EXAMES ===================== */}
        <TabsContent value="exams" className="animate-in fade-in slide-in-from-bottom-2 duration-300">
          <Painel icone={FlaskConical} titulo="Catálogo de agendamento" descricao="Escolha um procedimento para ver e cadastrar os tipos de exame dele">
            <div className="grid grid-cols-1 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:divide-x divide-border/50">
              {/* Procedimentos */}
              <div className="flex flex-col">
                <div className="p-4 border-b border-border/40 space-y-2">
                  <p className="text-xs font-semibold text-muted-foreground">Procedimentos ({procedures.length})</p>
                  <div className="flex gap-2">
                    <Input
                      placeholder="Novo procedimento"
                      value={newProcName}
                      onChange={(e) => setNewProcName(e.target.value)}
                      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); handleAddProc() } }}
                      className="h-10 rounded-xl"
                    />
                    <Button onClick={handleAddProc} disabled={!newProcName.trim()} size="icon" className="h-10 w-10 shrink-0 rounded-xl" aria-label="Adicionar procedimento">
                      <Plus className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
                <ul className="p-2 space-y-1 max-h-[460px] overflow-y-auto custom-scrollbar">
                  {procedures.map((p) => {
                    const ativo = p === newExamTypeProc
                    const qtd = examTypes.filter((t) => t.procedure === p).length
                    return (
                      <li key={p} className="group relative">
                        <button
                          onClick={() => setNewExamTypeProc(p)}
                          className={cn(
                            "w-full flex items-center gap-3 pl-3 pr-12 py-2.5 rounded-xl text-left transition-colors",
                            ativo ? "bg-primary/10 text-primary" : "hover:bg-accent/40 text-foreground",
                          )}
                        >
                          <span className="flex-1 truncate text-sm font-semibold uppercase">{p}</span>
                          <span className={cn("text-[11px] tabular-nums px-1.5 rounded-md", ativo ? "bg-primary/15" : "bg-accent/60 text-muted-foreground")}>{qtd}</span>
                          <ChevronRight className={cn("h-4 w-4 shrink-0 transition-opacity", ativo ? "opacity-100" : "opacity-0 group-hover:opacity-50")} />
                        </button>
                        <div className="absolute right-1 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                          <BotaoExcluir onClick={() => handleDeleteProc(p)} rotulo={`Excluir ${p}`} />
                        </div>
                      </li>
                    )
                  })}
                  {procedures.length === 0 && <Vazio texto="Nenhum procedimento cadastrado." />}
                </ul>
              </div>

              {/* Tipos do procedimento selecionado */}
              <div className="flex flex-col border-t md:border-t-0 border-border/50">
                <div className="p-4 border-b border-border/40 space-y-2">
                  <p className="text-xs font-semibold text-muted-foreground">
                    Tipos de exame {newExamTypeProc && <>de <span className="text-primary uppercase">{newExamTypeProc}</span></>} ({tiposDoProc.length})
                  </p>
                  <div className="flex gap-2">
                    <Input
                      placeholder={newExamTypeProc ? "Novo tipo de exame" : "Cadastre um procedimento primeiro"}
                      disabled={!newExamTypeProc}
                      value={newExamTypeName}
                      onChange={(e) => setNewExamTypeName(e.target.value)}
                      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); handleAddExamType() } }}
                      className="h-10 rounded-xl"
                    />
                    <Button onClick={handleAddExamType} disabled={!newExamTypeProc || !newExamTypeName.trim()} size="icon" className="h-10 w-10 shrink-0 rounded-xl" aria-label="Adicionar tipo de exame">
                      <Plus className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
                <ul className="p-2 grid grid-cols-1 sm:grid-cols-2 gap-1 content-start max-h-[460px] overflow-y-auto custom-scrollbar">
                  {tiposDoProc.map((t) => (
                    <li key={t.name} className="group flex items-center justify-between gap-2 pl-3 pr-1 py-1.5 rounded-xl hover:bg-accent/40 transition-colors">
                      <span className="truncate text-sm font-medium uppercase text-foreground" title={t.name}>{t.name}</span>
                      <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                        <BotaoExcluir onClick={() => handleDeleteExamType(t.procedure, t.name)} rotulo={`Excluir ${t.name}`} />
                      </div>
                    </li>
                  ))}
                  {newExamTypeProc && tiposDoProc.length === 0 && (
                    <li className="sm:col-span-2"><Vazio texto="Nenhum tipo cadastrado para este procedimento." /></li>
                  )}
                </ul>
              </div>
            </div>
          </Painel>
        </TabsContent>

        {/* ===================== SISTEMA ===================== */}
        <TabsContent value="system" className="animate-in fade-in slide-in-from-bottom-2 duration-300 space-y-4">
          <Painel icone={FileSpreadsheet} titulo="Importar e exportar" descricao={`Dados das internações · ${patients.length.toLocaleString("pt-BR")} registros carregados`}>
            <div className="p-5 flex flex-wrap gap-3">
              <ImportCSVModal />
              <ExportPDFModal patients={patients} />
              <ExportCSVModal
                patients={patients}
                selectedCity={null}
                selectedDestination={null}
                selectedMonth={null}
                selectedYear={null}
              />
            </div>
          </Painel>

          <SecaoTitulo icone={ImageIcon} titulo="Identidade visual" />
          <LogoUploadSection />

          <SecaoTitulo icone={Monitor} titulo="Painel de chamada (TV)" />
          <PainelImagemSection />
        </TabsContent>
      </Tabs>
    </div>
  )
}

// ---------- Peças visuais compartilhadas pelas abas ----------

function iniciais(nome: string) {
  const partes = nome.trim().split(/\s+/).filter(Boolean)
  if (partes.length === 0) return "?"
  return ((partes[0][0] || "") + (partes.length > 1 ? partes[partes.length - 1][0] : partes[0][1] || "")).toUpperCase()
}

function Painel({
  icone: Icone, titulo, descricao, acao, children,
}: {
  icone: React.ElementType
  titulo: string
  descricao?: string
  acao?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <section className="rounded-2xl bg-card border border-border/60 shadow-card overflow-hidden">
      <header className="flex items-center justify-between gap-3 px-5 py-4 border-b border-border/50">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2 rounded-xl bg-primary/10 shrink-0">
            <Icone className="h-4 w-4 text-primary" />
          </div>
          <div className="min-w-0">
            <h3 className="font-bold text-foreground leading-tight">{titulo}</h3>
            {descricao && <p className="text-xs text-muted-foreground truncate">{descricao}</p>}
          </div>
        </div>
        {acao && <div className="shrink-0">{acao}</div>}
      </header>
      {children}
    </section>
  )
}

function SecaoTitulo({ icone: Icone, titulo }: { icone: React.ElementType; titulo: string }) {
  return (
    <div className="flex items-center gap-2 pt-4 px-1 text-sm font-bold text-muted-foreground">
      <Icone className="h-4 w-4" />
      {titulo}
    </div>
  )
}

function Busca({ valor, onChange, placeholder }: { valor: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="p-4 pb-2">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <input
          value={valor}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full h-9 pl-9 pr-8 rounded-xl bg-accent/30 border border-border/50 text-sm outline-none focus:border-primary/50 focus:bg-card transition-colors"
        />
        {valor && (
          <button onClick={() => onChange("")} aria-label="Limpar busca" className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground">
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  )
}

function Linha({
  sigla, nome, detalhe, lado, acoes, destaque, compacta, cor = "primary",
}: {
  sigla?: string
  nome: string
  detalhe?: string
  lado?: React.ReactNode
  acoes?: React.ReactNode
  destaque?: boolean
  compacta?: boolean
  cor?: "primary" | "emerald"
}) {
  return (
    <li className={cn("group flex items-center gap-3 px-5 hover:bg-accent/30 transition-colors", compacta ? "py-2" : "py-2.5")}>
      {sigla && (
        <div
          className={cn(
            "h-9 w-9 shrink-0 rounded-full grid place-items-center text-[11px] font-bold transition-colors",
            destaque
              ? "bg-primary text-white"
              : cor === "emerald"
                ? "bg-emerald-50 text-emerald-600 group-hover:bg-emerald-500 group-hover:text-white"
                : "bg-accent/60 text-muted-foreground group-hover:bg-primary/10 group-hover:text-primary",
          )}
        >
          {sigla}
        </div>
      )}
      <div className="min-w-0 flex-1">
        <p className={cn("truncate font-semibold text-foreground", compacta ? "text-sm uppercase" : "text-sm")} title={nome}>{nome}</p>
        {detalhe && <p className="truncate text-xs text-muted-foreground font-mono">{detalhe}</p>}
      </div>
      {lado}
      {acoes && (
        <div className="flex items-center gap-0.5 shrink-0 opacity-40 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
          {acoes}
        </div>
      )}
    </li>
  )
}

function BotaoExcluir({ onClick, rotulo }: { onClick: () => void; rotulo: string }) {
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={rotulo}
      title={rotulo}
      className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10 rounded-lg"
      onClick={onClick}
    >
      <Trash2 className="h-4 w-4" />
    </Button>
  )
}

function Vazio({ texto }: { texto: string }) {
  return <p className="py-8 text-center text-sm text-muted-foreground">{texto}</p>
}
