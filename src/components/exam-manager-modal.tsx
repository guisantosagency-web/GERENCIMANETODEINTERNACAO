"use client"
import { useState, useEffect, useMemo } from "react"
import { createBrowserClient } from "@supabase/ssr"
import { Plus, Trash2, Save, ChevronRight, Loader2 } from "lucide-react"
import { EstadoVazio, ICONES, Selo } from "@/components/pagina"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import { FOCO } from "@/components/central-dashboards/ui"
import { avisar, confirmar } from "@/lib/feedback"
import { useDestaque } from "@/components/listagem"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet"

interface ExamManagerModalProps {
  isOpen: boolean
  onOpenChange: (open: boolean) => void
  onUpdate: () => void
}

export function ExamManagerModal({ isOpen, onOpenChange, onUpdate }: ExamManagerModalProps) {
  const [procedures, setProcedures] = useState<any[]>([])
  const [examTypes, setExamTypes] = useState<any[]>([])
  const [selectedProc, setSelectedProc] = useState<any>(null)
  const [isLoading, setIsLoading] = useState(false)
  // Ação em andamento (uma por vez): "proc", "tipo" ou o id do item sendo excluído
  const [ocupado, setOcupado] = useState<string | null>(null)
  const isSaving = ocupado !== null
  const [procNovo, destacarProc] = useDestaque()
  const [tipoNovo, destacarTipo] = useDestaque()

  const [newProcName, setNewProcName] = useState("")
  const [newTypeName, setNewTypeName] = useState("")

  const supabase = useMemo(() => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!), [])

  const loadData = async () => {
    setIsLoading(true)
    try {
      const { data: pData } = await supabase.from("exam_procedures_list").select("*").order("name")
      const { data: tData } = await supabase.from("exam_types_list").select("*").order("name")
      setProcedures(pData || [])
      setExamTypes(tData || [])
      if (pData && pData.length > 0 && !selectedProc) {
        setSelectedProc(pData[0])
      }
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    if (isOpen) loadData()
  }, [isOpen])

  const handleAddProc = async () => {
    if (!newProcName.trim() || isSaving) return
    setOcupado("proc")
    try {
      const { error } = await supabase.from("exam_procedures_list").insert([{ name: newProcName.toUpperCase() }])
      if (error) throw error
      const nome = newProcName.toUpperCase()
      setNewProcName("")
      await loadData()
      onUpdate()
      destacarProc(nome)
      avisar(`Procedimento ${nome} cadastrado.`, "sucesso")
    } catch (e: any) {
      avisar("Erro ao adicionar procedimento: " + e.message)
    } finally {
      setOcupado(null)
    }
  }

  const handleDeleteProc = async (id: string, name: string) => {
    if (!(await confirmar(`Deseja realmente excluir o procedimento ${name}? Isso pode afetar agendamentos e configurações de vagas.`))) return
    setOcupado(`p:${id}`)
    try {
      const { error } = await supabase.from("exam_procedures_list").delete().eq("id", id)
      if (error) throw error
      if (selectedProc?.id === id) setSelectedProc(null)
      await loadData()
      onUpdate()
      avisar(`Procedimento ${name} excluído.`, "sucesso")
    } catch (e: any) {
      avisar("Erro ao excluir: " + e.message)
    } finally {
      setOcupado(null)
    }
  }

  const handleAddType = async () => {
    if (!newTypeName.trim() || !selectedProc || isSaving) return
    setOcupado("tipo")
    try {
      const { error } = await supabase.from("exam_types_list").insert([{
        name: newTypeName.toUpperCase(),
        procedure_name: selectedProc.name
      }])
      if (error) throw error
      const nome = newTypeName.toUpperCase()
      setNewTypeName("")
      await loadData()
      onUpdate()
      destacarTipo(nome)
      avisar(`Especificação ${nome} cadastrada.`, "sucesso")
    } catch (e: any) {
      avisar("Erro ao adicionar tipo: " + e.message)
    } finally {
      setOcupado(null)
    }
  }

  const handleDeleteType = async (id: string, name: string) => {
    if (isSaving || !(await confirmar(`Excluir a especificação ${name}?`))) return
    setOcupado(`t:${id}`)
    try {
      const { error } = await supabase.from("exam_types_list").delete().eq("id", id)
      if (error) throw error
      await loadData()
      onUpdate()
      avisar(`Especificação ${name} excluída.`, "sucesso")
    } catch (e: any) {
      avisar("Erro ao excluir: " + e.message)
    } finally {
      setOcupado(null)
    }
  }

  const filteredTypes = useMemo(() => {
    if (!selectedProc) return []
    return examTypes.filter(t => t.procedure_name === selectedProc.name)
  }, [examTypes, selectedProc])

  return (
    <Sheet open={isOpen} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-none h-full flex flex-col gap-0 p-0 bg-card overflow-hidden">
        <SheetTitle className="sr-only">Procedimentos e especificações de exames</SheetTitle>
        <SheetDescription className="sr-only">Cadastro de procedimentos e tipos de exame</SheetDescription>
        <div className="flex items-center gap-3 p-4 pr-12 border-b">
          <Selo icon={ICONES.exames} />
          <div className="min-w-0">
            <p className="text-base font-semibold text-foreground leading-tight">Catálogo de exames</p>
            <p className="text-xs text-muted-foreground">Procedimentos e suas especificações</p>
          </div>
        </div>
        <div className="flex flex-col md:flex-row flex-1 min-h-0">

          {/* LATERAL: PROCEDIMENTOS */}
          <div className="w-full md:w-[360px] shrink-0 max-h-[45%] md:max-h-none border-b md:border-b-0 md:border-r flex flex-col min-h-0">
            <div className="p-4 border-b space-y-3">
              <h3 className="flex items-center gap-2 text-base font-semibold text-foreground"><ICONES.formulario aria-hidden className="h-4 w-4 text-muted-foreground" />Procedimentos</h3>
              <div className="flex gap-2">
                <Input
                  aria-label="Novo procedimento"
                  placeholder="Novo procedimento..."
                  value={newProcName}
                  onChange={e => setNewProcName(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleAddProc()}
                  className="h-10 rounded-lg text-sm"
                />
                <Button
                  aria-label="Adicionar procedimento"
                  onClick={handleAddProc}
                  disabled={isSaving || !newProcName.trim()}
                  className="h-11 w-11 md:h-10 md:w-10 p-0 shrink-0"
                >
                  {ocupado === "proc" ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                </Button>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-2 space-y-1">
              {isLoading && procedures.length === 0 ? (
                <div className="flex flex-col gap-2 p-2">
                  {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-10 rounded-lg" />)}
                </div>
              ) : procedures.length === 0 ? (
                <p className="text-center py-8 text-sm text-muted-foreground">Nenhum procedimento cadastrado.</p>
              ) : procedures.map(p => (
                <div
                  key={p.id}
                  ref={procNovo === p.name ? (el) => el?.scrollIntoView({ block: "nearest" }) : undefined}
                  className={cn("flex items-center gap-1 rounded-lg pr-1", procNovo === p.name && "ring-2 ring-inset ring-primary", selectedProc?.id === p.id ? "bg-brand-soft text-brand-strong" : "text-secondary-foreground hover:bg-muted")}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedProc(p)}
                    aria-current={selectedProc?.id === p.id ? "true" : undefined}
                    className={cn("flex-1 min-w-0 min-h-10 px-3 py-2 text-left text-sm rounded-lg flex items-center justify-between gap-2", selectedProc?.id === p.id && "font-semibold", FOCO)}
                  >
                    <span className="min-w-0">
                      <span className="block break-words">{p.name}</span>
                      {!isLoading && <span className="block text-xs font-normal text-muted-foreground">{examTypes.filter(t => t.procedure_name === p.name).length} especificações</span>}
                    </span>
                    {selectedProc?.id === p.id && <ChevronRight aria-hidden className="h-4 w-4 shrink-0" />}
                  </button>
                  <button
                    type="button"
                    aria-label={`Excluir procedimento ${p.name}`}
                    title="Excluir procedimento"
                    onClick={() => handleDeleteProc(p.id, p.name)}
                    disabled={isSaving}
                    className={cn("disabled:opacity-50 h-11 w-11 md:h-9 md:w-9 shrink-0 grid place-items-center rounded-lg text-muted-foreground hover:text-destructive", FOCO)}
                  >
                    {ocupado === `p:${p.id}` ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <Trash2 aria-hidden className="h-4 w-4" />}
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* CONTEÚDO: TIPOS DE EXAME */}
          <div className="flex-1 min-w-0 min-h-0 flex flex-col">
            <div className="p-4 border-b">
              <h2 className="text-base font-semibold text-foreground">
                {selectedProc ? selectedProc.name : "Selecione um procedimento"}
              </h2>
              <p className="text-xs text-muted-foreground">Gerenciamento de tipos de exames específicos</p>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-4 space-y-4">
              {!selectedProc ? (
                <EstadoVazio icon={ICONES.formulario} titulo="Selecione uma categoria" dica="Para gerenciar os tipos de exames, selecione um procedimento na lista." className="shadow-none border-dashed" />
              ) : (
                <>
                  <div className="space-y-1.5 rounded-2xl border bg-muted/40 p-4">
                    <Label htmlFor="novo-tipo" className="text-sm font-medium text-secondary-foreground">Nova especificação de exame</Label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <Input
                        id="novo-tipo"
                        placeholder="Ex.: crânio, abdome total..."
                        value={newTypeName}
                        onChange={e => setNewTypeName(e.target.value)}
                        onKeyDown={e => e.key === 'Enter' && handleAddType()}
                        className="h-10 rounded-lg text-sm"
                      />
                      <Button onClick={handleAddType} disabled={isSaving || !newTypeName.trim()} className="h-10 gap-2">
                        {ocupado === "tipo" ? <Loader2 className="animate-spin h-4 w-4" /> : <Save className="h-4 w-4" />}
                        Cadastrar
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <h4 className="text-sm font-semibold text-foreground">Exames cadastrados ({filteredTypes.length})</h4>
                    {filteredTypes.length === 0 ? (
                      <p className="py-8 text-center text-sm text-muted-foreground border border-dashed rounded-lg">Nenhum exame específico cadastrado para este procedimento.</p>
                    ) : (
                      <ul className="grid sm:grid-cols-2 gap-2">
                        {filteredTypes.map(t => (
                          <li key={t.id} ref={tipoNovo === t.name ? (el) => el?.scrollIntoView({ block: "nearest" }) : undefined}
                            className={cn("flex items-center justify-between gap-3 rounded-xl border py-1 pl-3 pr-1 min-w-0 transition-colors", tipoNovo === t.name && "border-primary bg-brand-soft")}>
                            <span className="text-sm text-foreground">{t.name}</span>
                            <Button
                              onClick={() => handleDeleteType(t.id, t.name)}
                              disabled={isSaving}
                              aria-label={`Excluir ${t.name}`}
                              title="Excluir"
                              variant="ghost"
                              className="h-11 w-11 md:h-9 md:w-9 shrink-0 p-0 text-muted-foreground hover:text-destructive"
                            >
                              {ocupado === `t:${t.id}` ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                            </Button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}
