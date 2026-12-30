"use client"

import { useState, useEffect, useMemo } from "react"
import { useAuth } from "@/lib/auth-context"
import { useProducao } from "@/lib/producao"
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
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useRouter } from "next/navigation"
import { DoctorSlotsManager } from "@/components/doctor-slots-manager"
import { AdminDashboard, chaveNome } from "@/components/admin-dashboard"
import { Shield } from "lucide-react"
import { BotaoOcupado, Listagem, SeloStatus, useDestaque } from "@/components/listagem"
import { Bloco, CabecalhoPagina, EstadoVazio, Grade, ICONES, Selo } from "@/components/pagina"
import { Secao } from "@/components/central-dashboards/ui"
import { FaixaStatus } from "@/components/central-dashboards/painel-internacoes"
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
    isLoading,
  } = useAuth()
  const router = useRouter()
  const producao = useProducao()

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

  // Estados de interface: carregamento, ações em andamento, validação e destaque
  const [carregandoExames, setCarregandoExames] = useState(true)
  const [erroExames, setErroExames] = useState(false)
  const [salvandoProc, setSalvandoProc] = useState(false)
  const [salvandoTipo, setSalvandoTipo] = useState(false)
  const [salvandoHorarios, setSalvandoHorarios] = useState(false)
  const [excluindo, setExcluindo] = useState<string | null>(null)
  const [erroProc, setErroProc] = useState("")
  const [erroTipo, setErroTipo] = useState("")
  const [erroUnidade, setErroUnidade] = useState("")
  const [procDestaque, destacarProc] = useDestaque()
  const [medicoDestaque, destacarMedico] = useDestaque()
  const [recepDestaque, destacarRecep] = useDestaque()
  const [tipoDestaque, destacarTipo] = useDestaque()
  const [unidadeDestaque, destacarUnidade] = useDestaque()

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
    setCarregandoExames(true)
    try {
      const { data: procs, error: errProcs } = await supabase.from("exam_procedures_list").select("*")
      const { data: types, error: errTypes } = await supabase.from("exam_types_list").select("*")

      if (procs) setProcedures(procs.map((p: any) => p.name))
      if (types) setExamTypes(types.map((t: any) => ({ procedure: t.procedure_name, name: t.name })))
      setErroExames(!!(errProcs || errTypes))
    } catch (e) {
      console.error(e)
      setErroExames(true)
    } finally {
      setCarregandoExames(false)
    }
  }

  // Trava o botão enquanto a ação roda e avisa o resultado
  // `sucesso` só é informado quando a ação confere o erro do banco
  const excluir = async (chave: string, acao: () => Promise<unknown>, sucesso?: string) => {
    setExcluindo(chave)
    try {
      await acao()
      if (sucesso) avisar(sucesso, "sucesso")
    } catch (e) {
      console.error(e)
      avisar("Não foi possível excluir. Tente novamente.", "erro")
    } finally {
      setExcluindo(null)
    }
  }

  const handleAddProc = async () => {
    const nome = newProcName.trim()
    if (salvandoProc) return
    if (!nome) return setErroProc("Informe o nome do procedimento.")
    if (procedures.some((p) => p.toLowerCase() === nome.toLowerCase())) return setErroProc("Este procedimento já está cadastrado.")
    setSalvandoProc(true)
    try {
      const { error } = await supabase.from("exam_procedures_list").insert([{ name: nome }])
      if (error) throw error
      setNewProcName("")
      await loadExamConfigs()
      destacarProc(nome)
      avisar("Procedimento cadastrado.", "sucesso")
    } catch (e) {
      console.error(e)
      avisar("Não foi possível cadastrar o procedimento.", "erro")
    } finally {
      setSalvandoProc(false)
    }
  }

  const handleDeleteProc = async (name: string) => {
    const qtd = examTypes.filter((t) => t.procedure === name).length
    if (!(await confirmar(`Remover procedimento "${name}"?${qtd ? ` Os ${qtd} tipos de exame dele deixam de aparecer no agendamento.` : ""}`))) return
    await excluir(`proc:${name}`, async () => {
      const { error } = await supabase.from("exam_procedures_list").delete().eq("name", name)
      if (error) throw error
      await loadExamConfigs()
    }, "Procedimento removido.")
  }

  const handleAddExamType = async () => {
    const nome = newExamTypeName.trim()
    if (!newExamTypeProc || salvandoTipo) return
    if (!nome) return setErroTipo("Informe o nome do tipo de exame.")
    if (examTypes.some((t) => t.procedure === newExamTypeProc && t.name.toLowerCase() === nome.toLowerCase())) return setErroTipo("Este tipo já está cadastrado neste procedimento.")
    setSalvandoTipo(true)
    try {
      const { error } = await supabase.from("exam_types_list").insert([{ procedure_name: newExamTypeProc, name: nome }])
      if (error) throw error
      setNewExamTypeName("")
      await loadExamConfigs()
      destacarTipo(nome)
      avisar("Tipo de exame cadastrado.", "sucesso")
    } catch (e) {
      console.error(e)
      avisar("Não foi possível cadastrar o tipo de exame.", "erro")
    } finally {
      setSalvandoTipo(false)
    }
  }

  const handleDeleteExamType = async (proc: string, name: string) => {
    if (!(await confirmar(`Remover tipo "${name}" de "${proc}"?`))) return
    await excluir(`tipo:${name}`, async () => {
      const { error } = await supabase.from("exam_types_list").delete().eq("procedure_name", proc).eq("name", name)
      if (error) throw error
      await loadExamConfigs()
    }, "Tipo de exame removido.")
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
    return <EstadoVazio icon={ICONES.alerta} titulo="Acesso negado" dica="Você não tem permissão para acessar esta página." className="max-w-md mx-auto mt-16" />
  }

  const handleRemoveDoctor = async (doctorId: string) => {
    if (doctorId === "1") return
    const doc = doctors.find((d) => d.id === doctorId)
    const hoje = new Date().toLocaleDateString("en-CA")
    const marcadas = consultations.filter((c) => c.doctor_id === doctorId && c.date >= hoje).length
    const alerta = marcadas ? ` Há ${marcadas} consulta(s) marcada(s) de hoje em diante com este médico: elas não são canceladas nem remarcadas.` : ""
    if (!(await confirmar(`Excluir o médico ${doc?.name ?? ""}?${alerta}`))) return
    await excluir(`medico:${doctorId}`, () => removeDoctor(doctorId), "Médico excluído.")
  }

  const handleRemoveReceptionist = async (receptionistId: string) => {
    const rec = receptionists.find((r) => r.id === receptionistId)
    if (!(await confirmar(`Excluir a recepcionista ${rec?.name ?? ""}? Ela perde o acesso ao sistema.`))) return
    await excluir(`recep:${receptionistId}`, async () => {
      await removeReceptionist(receptionistId)
      if (rec) {
        const updatedUsers = usersList.filter((u) => u.username !== rec.username)
        setUsersList(updatedUsers)
        localStorage.setItem("hto_users", JSON.stringify(updatedUsers))
      }
    }, "Recepcionista excluída.")
  }

  const handleRemoveProcedencia = async (procedenciaId: string) => {
    if (await confirmar("Tem certeza que deseja excluir esta unidade?")) {
      await excluir(`unidade:${procedenciaId}`, () => removeProcedencia(procedenciaId), "Unidade excluída.")
    }
  }

  const handleUpdateVisitingHours = async () => {
    setSalvandoHorarios(true)
    try {
      await updateVisitingHours(hoursForm)
      avisar("Horários salvos.", "sucesso")
    } catch (error) {
      console.error(error)
      avisar("Não foi possível salvar os horários.", "erro")
    } finally {
      setSalvandoHorarios(false)
    }
  }

  const handleAddProcedencia = async () => {
    // Mesmas condições que o cadastro já ignorava; agora aparecem junto ao campo
    const nome = newProcedenciaName.toUpperCase().trim()
    if (addingProcedencia) return
    if (!nome) return setErroUnidade("Informe o nome da unidade.")
    if (nome === "RESIDÊNCIA") return setErroUnidade("Residência já é uma opção própria e não é cadastrada como unidade.")
    if (procedencias.some((p) => p.name.toUpperCase() === nome)) return setErroUnidade("Esta unidade já está cadastrada.")

    setAddingProcedencia(true)
    try {
      if (!(await addProcedencia(newProcedenciaName))) throw new Error("não gravou")
      setNewProcedenciaName("")
      destacarUnidade(nome)
      avisar("Unidade cadastrada com sucesso!")
    } catch (error) {
      avisar("Erro ao cadastrar unidade", "erro")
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
  const linhasRecep = [
    ...(buscaRecep.trim() ? [] : [{ id: "admin", name: "Administrador", username: "admin", original: null }]),
    ...recepFiltradas.map((r) => ({ id: r.id, name: r.name, username: r.username, original: r })),
  ]
  // Internações + exames + consultas/retornos + entregas
  const registrosDe = (nome: string) => (stats.receptionistStats[chaveNome(nome)] || 0) + producao.itens.filter((i) => chaveNome(i.nome) === chaveNome(nome)).length
  const acaoExcluir = (chave: string, onClick: () => void) => ({
    rotulo: "Excluir", icon: ICONES.excluir, perigo: true, onClick, ocupado: excluindo === chave, desabilitado: !!excluindo,
  })
  const vazioBusca = (titulo: string, busca: string, limpar: (v: string) => void) => ({
    titulo,
    filtros: busca.trim() ? [`Busca: ${busca}`] : [],
    acao: busca ? { rotulo: "Limpar busca", onClick: () => limpar("") } : undefined,
  })

  const ABAS = [
    { value: "dashboard", label: "Dashboard", icone: ICONES.dashboard },
    { value: "team", label: "Equipe", icone: ICONES.pacientes, total: receptionists.length + doctors.length },
    { value: "flow", label: "Vagas", icone: ICONES.vagas },
    { value: "exams", label: "Exames", icone: ICONES.exames, total: procedures.length },
    { value: "units", label: "Unidades e visitas", icone: ICONES.procedencia, total: procedencias.length },
    { value: "system", label: "Sistema", icone: ICONES.admin },
  ]

  return (
    <Tabs value={aba} onValueChange={setAba} className="space-y-4 pb-10">
      <CabecalhoPagina
        icon={ICONES.admin}
        titulo="Administração"
        descricao="Equipe, fluxo, catálogo de exames e sistema"
        acoes={
            <span className="inline-flex items-center gap-2 h-10 px-4 rounded-full border border-border/60 bg-card text-secondary-foreground text-xs font-medium">
              <Shield aria-hidden className="h-4 w-4" />
              Modo administrador
            </span>
        }
      />

      <TabsList aria-label="Áreas da administração" className="h-auto w-full grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-1 p-1.5 rounded-3xl bg-card border border-border/60">
              {ABAS.map(({ value, label, icone: Icone, total }) => (
                <TabsTrigger
                  key={value}
                  value={value}
                  className="h-11 rounded-full border-0 px-4 gap-2 text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:font-semibold data-[state=active]:shadow-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                >
                  <Icone aria-hidden className="h-4 w-4" />
                  {label}
                  {total !== undefined && (
                    <span className="min-w-5 h-5 px-1.5 rounded-full bg-muted text-xs leading-5 tabular-nums text-secondary-foreground">{total}</span>
                  )}
                </TabsTrigger>
              ))}
            </TabsList>

        {/* ===================== DASHBOARD ===================== */}
        <TabsContent value="dashboard" className="animate-in fade-in duration-150">
          <AdminDashboard onAbrirEquipe={() => setAba("team")} />
        </TabsContent>

        {/* ===================== EQUIPE ===================== */}
        <TabsContent value="team" className="animate-in fade-in duration-150 space-y-4">
          <FaixaStatus rotulo="Resumo da equipe" grade="grid-cols-1 sm:grid-cols-3" itens={[
                { titulo: "Usuários", valor: receptionists.length + 1, detalhe: "incluindo o administrador", icon: ICONES.pacientes },
                { titulo: "Médicos", valor: doctors.length, detalhe: "no corpo clínico", icon: ICONES.medico },
                { titulo: "Recepcionistas", valor: receptionists.length, detalhe: "com acesso ao sistema", icon: ICONES.recepcionista },
              ]} />
          <Grade className="items-stretch">
            <Bloco largura={6}>
              <Cartao>
              <Cabecalho icone={ICONES.medico} titulo="Corpo clínico" descricao={`${doctors.length} médicos cadastrados`} acao={<AddDoctorModal onSalvo={destacarMedico} />}>
                <Busca valor={buscaMedico} onChange={setBuscaMedico} placeholder="Buscar por nome ou especialidade" />
              </Cabecalho>
              <Listagem
                rotulo="Corpo clínico"
                tituloNome="Médico"
                ordenarPorNome
                itens={medicosFiltrados}
                chave={(d) => d.id}
                nome={(d) => d.name}
                meta={(d) => d.specialty || "Sem especialidade"}
                acoesExtras={(d) => <EditDoctorModal doctor={d} onSalvo={destacarMedico} />}
                destaque={doctors.find((d) => d.name === medicoDestaque)?.id}
                acoes={(d) => (d.id !== "1" ? [acaoExcluir(`medico:${d.id}`, () => handleRemoveDoctor(d.id))] : [])}
                porPagina={10}
                chaveFiltro={buscaMedico}
                carregando={isLoading}
                vazio={vazioBusca("Nenhum médico encontrado", buscaMedico, setBuscaMedico)}
                lista
                ordemInicial={{ coluna: "nome", direcao: "asc" }}
                alturaMaxima={null}
                className={NO_CARTAO}
              />
              </Cartao>
            </Bloco>

            <Bloco largura={6}>
              <Cartao>
              <Cabecalho icone={ICONES.recepcionista} titulo="Recepcionistas" descricao={`${receptionists.length} com acesso ao sistema`} acao={<AddReceptionistModal onSalvo={destacarRecep} />}>
                <Busca valor={buscaRecep} onChange={setBuscaRecep} placeholder="Buscar por nome ou usuário" />
              </Cabecalho>
              <Listagem
                rotulo="Recepcionistas"
                tituloNome="Nome"
                ordenarPorNome
                itens={linhasRecep}
                chave={(r) => r.id}
                nome={(r) => r.name}
                meta={(r) => (r.original ? `${r.username} · ${registrosDe(r.name)} ${registrosDe(r.name) === 1 ? "registro" : "registros"}` : `${r.username} · Sistema`)}
                acoesExtras={(r) => r.original && <EditReceptionistModal receptionist={r.original} onSalvo={destacarRecep} />}
                acoes={(r) => (r.original ? [acaoExcluir(`recep:${r.id}`, () => handleRemoveReceptionist(r.id))] : [])}
                destaque={receptionists.find((r) => r.name === recepDestaque)?.id}
                porPagina={10}
                chaveFiltro={buscaRecep}
                carregando={isLoading}
                vazio={vazioBusca("Nenhuma recepcionista encontrada", buscaRecep, setBuscaRecep)}
                lista
                ordemInicial={{ coluna: "nome", direcao: "asc" }}
                alturaMaxima={null}
                className={NO_CARTAO}
              />
              </Cartao>
            </Bloco>
          </Grade>
        </TabsContent>

        {/* ===================== FLUXO ===================== */}
        <TabsContent value="flow" className="animate-in fade-in duration-150 space-y-4">
          <DoctorSlotsManager />
        </TabsContent>

        {/* ===================== EXAMES ===================== */}
        <TabsContent value="exams" className="animate-in fade-in duration-150 space-y-4">
          <Grade className="items-stretch">
            <Bloco largura={4}>
              <Cartao>
              <Cabecalho icone={ICONES.formulario} titulo="Procedimentos" descricao={`${procedures.length} cadastrados · toque para ver os tipos`}>
                <div>
                  <div className="flex gap-2">
                    <Input
                      placeholder="Novo procedimento"
                      aria-label="Novo procedimento"
                      aria-invalid={!!erroProc}
                      aria-describedby={erroProc ? "erro-proc" : undefined}
                      value={newProcName}
                      onChange={(e) => { setNewProcName(e.target.value); setErroProc("") }}
                      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); handleAddProc() } }}
                      className="h-10 border-input"
                    />
                    <BotaoOcupado onClick={handleAddProc} ocupado={salvandoProc} textoOcupado="" size="icon" className="h-10 w-10 shrink-0" aria-label="Adicionar procedimento">
                      <ICONES.novo className="h-4 w-4" />
                    </BotaoOcupado>
                  </div>
                  <ErroCampo id="erro-proc" texto={erroProc} />
                </div>
              </Cabecalho>
              <Listagem
                rotulo="Procedimentos"
                tituloNome="Procedimento"
                ordenarPorNome
                itens={procedures}
                chave={(p) => p}
                nome={(p) => p}
                meta={(p) => `${examTypes.filter((t) => t.procedure === p).length} tipos de exame`}
                onAbrir={(p) => { setNewExamTypeProc(p); setErroTipo("") }}
                selecionado={newExamTypeProc}
                acoes={(p) => [acaoExcluir(`proc:${p}`, () => handleDeleteProc(p))]}
                destaque={procDestaque}
                carregando={carregandoExames}
                erro={erroExames}
                onTentarNovamente={loadExamConfigs}
                vazio={{ titulo: "Nenhum procedimento cadastrado", dica: "Cadastre o primeiro no campo acima.", icon: ICONES.formulario }}
                lista
                ordemInicial={{ coluna: "nome", direcao: "asc" }}
                alturaMaxima={null}
                className={NO_CARTAO}
              />
              </Cartao>
            </Bloco>

            <Bloco largura={8}>
              <Cartao>
              <Cabecalho
                icone={ICONES.exames}
                titulo={newExamTypeProc ? `Tipos de exame de ${newExamTypeProc}` : "Tipos de exame"}
                descricao={`${tiposDoProc.length} cadastrados`}
              >
                <div>
                  <div className="flex gap-2">
                    <Input
                      placeholder={newExamTypeProc ? "Novo tipo de exame" : "Cadastre um procedimento primeiro"}
                      aria-label="Novo tipo de exame"
                      aria-invalid={!!erroTipo}
                      aria-describedby={erroTipo ? "erro-tipo" : undefined}
                      disabled={!newExamTypeProc}
                      value={newExamTypeName}
                      onChange={(e) => { setNewExamTypeName(e.target.value); setErroTipo("") }}
                      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); handleAddExamType() } }}
                      className="h-10 border-input"
                    />
                    <BotaoOcupado onClick={handleAddExamType} ocupado={salvandoTipo} textoOcupado="Adicionando..." disabled={!newExamTypeProc} className="h-10 shrink-0 gap-1" aria-label="Adicionar tipo de exame">
                      <ICONES.novo className="h-4 w-4" />
                      <span className="hidden sm:inline">Adicionar</span>
                    </BotaoOcupado>
                  </div>
                  <ErroCampo id="erro-tipo" texto={erroTipo} />
                </div>
              </Cabecalho>
              <Listagem
                rotulo="Tipos de exame"
                tituloNome="Tipo de exame"
                ordenarPorNome
                itens={tiposDoProc}
                chave={(t) => t.name}
                nome={(t) => t.name}
                acoes={(t) => [acaoExcluir(`tipo:${t.name}`, () => handleDeleteExamType(t.procedure, t.name))]}
                destaque={tipoDestaque}
                porPagina={8}
                lista
                ordemInicial={{ coluna: "nome", direcao: "asc" }}
                alturaMaxima={null}
                className={NO_CARTAO}
                chaveFiltro={newExamTypeProc}
                carregando={carregandoExames}
                erro={erroExames}
                onTentarNovamente={loadExamConfigs}
                vazio={{ titulo: newExamTypeProc ? "Nenhum tipo cadastrado para este procedimento" : "Cadastre um procedimento primeiro", icon: ICONES.exames }}
              />
              </Cartao>
            </Bloco>
          </Grade>
        </TabsContent>

        {/* ===================== UNIDADES E VISITAS ===================== */}
        <TabsContent value="units" className="animate-in fade-in duration-150">
          <Grade className="items-stretch">
            <Bloco largura={4} className="md:col-span-12 [&>section]:h-full">
              <Secao icon={ICONES.horario} titulo="Horários de visita" detalhe="Exibidos na ficha de internação">
                <div className="space-y-4">
                  {[
                    { id: "enfermaria", rotulo: "Enfermaria", ex: "Ex: 14h às 16h e 18h às 20h", campo: "enfermaria" as const },
                    { id: "uti", rotulo: "UTI", ex: "Ex: 10h às 11h e 16h às 17h", campo: "uti" as const },
                    { id: "trocas", rotulo: "Trocas de acompanhantes", ex: "Ex: 8h, 14h e 20h", campo: "trocas_acompanhantes" as const },
                  ].map((f) => (
                    <div key={f.id} className="space-y-1.5">
                      <Label htmlFor={f.id} className="text-sm font-medium text-secondary-foreground">{f.rotulo}</Label>
                      <Input
                        id={f.id}
                        placeholder={f.ex}
                        value={hoursForm[f.campo]}
                        onChange={(e) => setHoursForm({ ...hoursForm, [f.campo]: e.target.value })}
                        className="h-10 border-input"
                      />
                    </div>
                  ))}
                  <BotaoOcupado onClick={handleUpdateVisitingHours} ocupado={salvandoHorarios} className="w-full h-10 gap-2">
                    <ICONES.confirmar className="h-4 w-4" />
                    Salvar horários
                  </BotaoOcupado>
                </div>
              </Secao>
            </Bloco>

            <Bloco largura={8}>
              <Cartao>
              <Cabecalho icone={ICONES.procedencia} titulo="Unidades de procedência" descricao={`${procedencias.length} origens de pacientes`}>
                <div>
                  <div className="flex flex-wrap gap-2">
                    <Input
                      placeholder="Nome da nova unidade"
                      aria-label="Nome da nova unidade"
                      aria-invalid={!!erroUnidade}
                      aria-describedby={erroUnidade ? "erro-unidade" : undefined}
                      value={newProcedenciaName}
                      onChange={(e) => { setNewProcedenciaName(e.target.value); setErroUnidade("") }}
                      className="h-10 flex-1 basis-40 border-input"
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault()
                          handleAddProcedencia()
                        }
                      }}
                    />
                    <BotaoOcupado onClick={handleAddProcedencia} ocupado={addingProcedencia} textoOcupado="Adicionando..." className="h-10 shrink-0">
                      <ICONES.novo className="h-4 w-4 mr-1" />
                      Adicionar
                    </BotaoOcupado>
                  </div>
                  <ErroCampo id="erro-unidade" texto={erroUnidade} />
                </div>
                <Busca valor={buscaUnidade} onChange={setBuscaUnidade} placeholder="Filtrar unidades" />
              </Cabecalho>
              <Listagem
                rotulo="Unidades de procedência"
                tituloNome="Unidade"
                ordenarPorNome
                itens={unidadesFiltradas}
                chave={(p) => p.id}
                nome={(p) => p.name}
                acoesExtras={(p) => <EditProcedenciaModal procedencia={p} />}
                acoes={(p) => [acaoExcluir(`unidade:${p.id}`, () => handleRemoveProcedencia(p.id))]}
                destaque={procedencias.find((p) => p.name === unidadeDestaque)?.id}
                porPagina={8}
                lista
                ordemInicial={{ coluna: "nome", direcao: "asc" }}
                alturaMaxima={null}
                className={NO_CARTAO}
                chaveFiltro={buscaUnidade}
                carregando={isLoading}
                vazio={vazioBusca(procedencias.length === 0 ? "Nenhuma unidade cadastrada" : "Nenhuma unidade encontrada", buscaUnidade, setBuscaUnidade)}
              />
              </Cartao>
            </Bloco>
          </Grade>
        </TabsContent>

        {/* ===================== SISTEMA ===================== */}
        <TabsContent value="system" className="animate-in fade-in duration-150">
          <Grade className="items-stretch">
            <Bloco largura={4} className="md:col-span-12 [&>section]:h-full">
              <Secao icon={ICONES.importar} titulo="Importar e exportar" detalhe="Dados das internações">
                <p className="text-[34px] leading-none font-semibold tabular-nums text-foreground">{patients.length.toLocaleString("pt-BR")}</p>
                <p className="mt-1.5 mb-4 text-xs text-muted-foreground">registros carregados</p>
                <div className="flex flex-col items-stretch gap-2 border-t pt-4 [&>*]:w-full">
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
              </Secao>
            </Bloco>
            <Bloco largura={8} className="[&>section]:h-full">
              <PainelImagemSection />
            </Bloco>
            <Bloco largura={12}>
              <LogoUploadSection />
            </Bloco>
          </Grade>
        </TabsContent>
    </Tabs>
  )
}

// ---------- Peças visuais compartilhadas pelas abas ----------

/** Título e lista num cartão só: colunas vizinhas começam e terminam juntas. */
const NO_CARTAO = "rounded-none border-0 border-t"
function Cartao({ children }: { children: React.ReactNode }) {
  return <div className="h-full overflow-hidden rounded-3xl border border-border/60 bg-card [&>section]:rounded-none [&>section]:border-0">{children}</div>
}

/** Título da listagem com busca ou cadastro, acima da `Listagem`. */
function Cabecalho({
  icone, titulo, descricao, acao, children,
}: {
  icone: React.ComponentProps<typeof Selo>["icon"]
  titulo: string
  descricao?: string
  acao?: React.ReactNode
  children?: React.ReactNode
}) {
  return (
    <section className="rounded-3xl bg-card border border-border/60 min-w-0 p-5 space-y-3">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Selo icon={icone} />
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-foreground leading-tight break-words">{titulo}</h2>
            {descricao && <p className="mt-0.5 text-xs text-muted-foreground">{descricao}</p>}
          </div>
        </div>
        {acao && <div className="shrink-0">{acao}</div>}
      </header>
      {children}
    </section>
  )
}

function ErroCampo({ id, texto }: { id: string; texto: string }) {
  if (!texto) return null
  return <p id={id} role="alert" className="mt-1.5 text-xs font-medium text-destructive">{texto}</p>
}

function Busca({ valor, onChange, placeholder }: { valor: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative">
      <ICONES.buscar aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
      <input
        value={valor}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="w-full h-10 pl-9 pr-9 rounded-full bg-muted border border-transparent text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      />
      {valor && (
        <button type="button" onClick={() => onChange("")} aria-label="Limpar busca" className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-muted-foreground hover:text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <ICONES.fechar className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  )
}
