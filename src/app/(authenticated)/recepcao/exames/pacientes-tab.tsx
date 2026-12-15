"use client"
import { useState, useEffect, useMemo } from "react"
import { createBrowserClient } from "@supabase/ssr"
import {
  Users, Search, Edit3, Trash2, RefreshCw, Loader2,
  UserCircle, Globe, User, Save, X, ChevronLeft, ChevronRight
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useAuth } from "@/lib/auth-context"
import { format, differenceInYears, parseISO, isValid } from "date-fns"
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet"
import { cn } from "@/lib/utils"

import { avisar, confirmar } from "@/lib/feedback"

const POR_PAGINA = 25

export default function PacientesTab() {
  const [patients, setPatients] = useState<any[]>([])
  const [examAppointments, setExamAppointments] = useState<any[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [isLoading, setIsLoading] = useState(false)
  const [searchTerm, setSearchTerm] = useState("")
  const [termo, setTermo] = useState("")        // busca já "assentada": uma requisição por pausa, não por tecla
  const [pagina, setPagina] = useState(0)
  const [recarga, setRecarga] = useState(0)
  const [isEditing, setIsEditing] = useState(false)
  const [selectedPatient, setSelectedPatient] = useState<any>(null)
  const [isSaving, setIsSaving] = useState(false)

  const { user } = useAuth()
  const supabase = useMemo(() => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!), [])

  useEffect(() => { const t = setTimeout(() => setTermo(searchTerm), 400); return () => clearTimeout(t) }, [searchTerm])
  useEffect(() => { setPagina(0) }, [termo])

  // Só a página atual vem do banco (busca, contagem e ordem feitas no servidor)
  useEffect(() => {
    let vivo = true
    const carregar = async () => {
      setIsLoading(true)
      try {
        let query = supabase.from("master_patients").select("*", { count: "exact" }).order("full_name")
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
      } finally {
        if (vivo) setIsLoading(false)
      }
    }
    carregar()
    return () => { vivo = false }
  }, [termo, pagina, recarga, supabase])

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

  const totalPaginas = Math.max(1, Math.ceil(totalCount / POR_PAGINA))
  const idadeDe = (d?: string | null) => {
    if (!d) return null
    const dt = parseISO(d.slice(0, 10))
    return isValid(dt) ? differenceInYears(new Date(), dt) : null
  }

  const handleEdit = (patient: any) => {
    setSelectedPatient({ ...patient })
    setIsEditing(true)
  }

  const handleDelete = async (id: string, name: string) => {
    if (!(await confirmar(`Deseja realmente excluir o paciente ${name}? Esta ação não pode ser desfeita e removerá o vínculo em outros módulos.`))) return

    setIsLoading(true)
    try {
      const { error } = await supabase.from("master_patients").delete().eq("id", id)
      if (error) throw error
      avisar("Paciente removido com sucesso.")
      setRecarga(n => n + 1)
    } catch (e: any) {
      avisar(`Erro ao excluir: ${e.message}`)
    } finally {
      setIsLoading(false)
    }
  }

  const savePatient = async () => {
    if (!selectedPatient) return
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
      setRecarga(n => n + 1)
    } catch (e: any) {
      avisar(`Erro ao salvar: ${e.message}`)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="space-y-5 animate-in fade-in duration-500 pb-24">
      {/* BARRA */}
      <div className="bg-white rounded-2xl p-4 md:p-5 shadow-sm border border-slate-100 flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="flex items-center gap-3 lg:pr-4 lg:border-r lg:border-slate-100 shrink-0">
          <div className="h-11 w-11 rounded-xl bg-teal-50 text-teal-600 border border-teal-100 grid place-items-center"><Users className="h-5 w-5" /></div>
          <div>
            <h2 className="text-base font-bold text-slate-800 leading-tight">Base de pacientes</h2>
            <p className="text-[11px] text-slate-400 font-medium">
              <b className="text-slate-600 tabular-nums">{totalCount.toLocaleString("pt-BR")}</b> {totalCount === 1 ? "paciente" : "pacientes"}{termo && " na busca"}
            </p>
          </div>
        </div>
        <div className="relative flex-1 min-w-[240px]">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Buscar por nome, CPF ou cartão SUS"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="h-11 pl-10 pr-9 bg-white border-slate-200 rounded-xl text-xs font-semibold text-slate-700 shadow-sm focus:border-teal-400"
          />
          {searchTerm && (
            <button onClick={() => setSearchTerm("")} aria-label="Limpar busca" className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"><X className="h-4 w-4" /></button>
          )}
        </div>
        <Button onClick={() => setRecarga(n => n + 1)} disabled={isLoading} className="h-11 px-5 rounded-xl bg-teal-50 text-teal-700 border border-teal-200 hover:bg-teal-500 hover:text-white font-bold text-xs gap-2 shadow-none">
          <RefreshCw className={cn("h-4 w-4", isLoading && "animate-spin")} /> Atualizar
        </Button>
      </div>

      {/* LISTA */}
      {isLoading && patients.length === 0 ? (
        <div className="py-32 flex flex-col items-center justify-center gap-4">
          <Loader2 className="h-10 w-10 text-teal-500 animate-spin" />
          <p className="text-xs font-semibold text-slate-400">Carregando pacientes...</p>
        </div>
      ) : patients.length === 0 ? (
        <div className="py-24 bg-white rounded-3xl flex flex-col items-center text-center border border-slate-100 shadow-sm">
          <div className="h-16 w-16 rounded-2xl bg-slate-50 border border-slate-200 grid place-items-center mb-4"><Search className="h-7 w-7 text-slate-300" /></div>
          <p className="text-sm font-bold text-slate-600">Nenhum paciente encontrado</p>
          <p className="text-xs text-slate-400 mt-1">Confira a grafia ou busque pelo CPF.</p>
        </div>
      ) : (
        <div className={cn("bg-white rounded-3xl overflow-hidden border border-slate-200/70 shadow-sm transition-opacity", isLoading && "opacity-60")}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm min-w-[900px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold uppercase tracking-widest text-slate-500">
                  <th className="py-3.5 pl-6 pr-4">Paciente</th>
                  <th className="py-3.5 px-4">Nascimento</th>
                  <th className="py-3.5 px-4">Município</th>
                  <th className="py-3.5 px-4">CPF</th>
                  <th className="py-3.5 px-4">Cartão SUS</th>
                  <th className="py-3.5 px-4 w-28">Origem</th>
                  <th className="py-3.5 pl-4 pr-6 w-28 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {patients.map((p) => {
                  const isSisreg = sisregMap[p.sus] || (p.cpf && sisregMap[p.cpf])
                  const anos = idadeDe(p.data_nascimento)
                  return (
                    <tr key={p.id} className="group hover:bg-teal-50/30 transition-colors">
                      <td className="py-3.5 pl-6 pr-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="font-bold text-slate-800 uppercase text-[13px] leading-tight">{p.full_name}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {p.data_nascimento
                          ? <><p className="text-xs font-bold text-slate-700 tabular-nums">{format(parseISO(p.data_nascimento.slice(0, 10)), 'dd/MM/yyyy')}</p>{anos !== null && <p className="text-[11px] text-slate-400 font-semibold">{anos} anos</p>}</>
                          : <span className="text-slate-300">—</span>}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-semibold text-slate-600 uppercase whitespace-nowrap">{p.municipio ? `${p.municipio} · ${p.estado || "MA"}` : <span className="text-slate-300">—</span>}</td>
                      <td className="py-3.5 px-4 font-mono text-xs font-semibold text-slate-600 whitespace-nowrap">{p.cpf || <span className="text-slate-300">—</span>}</td>
                      <td className="py-3.5 px-4 font-mono text-xs font-semibold text-slate-600 whitespace-nowrap">{p.sus || <span className="text-slate-300">—</span>}</td>
                      <td className="py-3.5 px-4">
                        <span className={cn("inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[10px] font-bold", isSisreg ? "bg-teal-50 text-teal-700 border-teal-200" : "bg-slate-50 text-slate-500 border-slate-200")}>
                          {isSisreg ? <Globe className="h-3 w-3" /> : <User className="h-3 w-3" />}{isSisreg ? "SISREG" : "Local"}
                        </span>
                      </td>
                      <td className="py-3.5 pl-4 pr-6">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button onClick={() => handleEdit(p)} title="Editar paciente" className="h-9 w-9 p-0 rounded-xl text-slate-500 bg-white border border-slate-200 hover:bg-orange-50 hover:text-orange-600 hover:border-orange-200 shadow-none"><Edit3 className="h-4 w-4" /></Button>
                          <Button onClick={() => handleDelete(p.id, p.full_name)} title="Excluir paciente" className="h-9 w-9 p-0 rounded-xl text-slate-500 bg-white border border-slate-200 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 shadow-none"><Trash2 className="h-4 w-4" /></Button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div className="bg-slate-50 px-6 py-3 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
            <span className="text-xs text-slate-500 tabular-nums">
              Mostrando <b className="text-slate-800">{(pagina * POR_PAGINA + 1).toLocaleString("pt-BR")}–{Math.min((pagina + 1) * POR_PAGINA, totalCount).toLocaleString("pt-BR")}</b> de <b className="text-slate-800">{totalCount.toLocaleString("pt-BR")}</b>
            </span>
            <div className="flex items-center gap-1.5">
              <button onClick={() => setPagina(n => Math.max(0, n - 1))} disabled={pagina === 0 || isLoading} className="h-9 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1 text-slate-700 hover:bg-white disabled:opacity-40"><ChevronLeft className="h-4 w-4" /> Anterior</button>
              <span className="px-2 text-xs text-slate-500 tabular-nums">Página <b className="text-slate-800">{pagina + 1}</b> de {totalPaginas.toLocaleString("pt-BR")}</span>
              <button onClick={() => setPagina(n => Math.min(totalPaginas - 1, n + 1))} disabled={pagina >= totalPaginas - 1 || isLoading} className="h-9 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1 text-slate-700 hover:bg-white disabled:opacity-40">Próxima <ChevronRight className="h-4 w-4" /></button>
            </div>
          </div>
        </div>
      )}

      {/* SHEET DE EDIÇÃO — desliza da direita */}
      <Sheet open={isEditing} onOpenChange={setIsEditing}>
        <SheetContent side="right" className="w-[480px] sm:max-w-[520px] p-0 border-l border-slate-200 bg-slate-50 flex flex-col shadow-2xl overflow-hidden">
          <SheetTitle className="sr-only">Editar paciente</SheetTitle>
          <SheetDescription className="sr-only">Altere os dados cadastrais do paciente</SheetDescription>
          {/* Header */}
          <div className="p-6 bg-teal-500 text-white shrink-0">
            <div className="flex items-center justify-between mb-3">
              <div className="h-9 w-9 bg-white/20 rounded-xl flex items-center justify-center">
                <UserCircle className="h-5 w-5" />
              </div>
              <button onClick={() => setIsEditing(false)} className="h-9 w-9 bg-white/10 hover:bg-white/20 rounded-xl flex items-center justify-center transition-colors">
                <X className="h-5 w-5" />
              </button>
            </div>
            <h3 className="text-xl font-bold uppercase tracking-tight">Editar paciente</h3>
            <p className="text-teal-100 text-[10px] font-bold uppercase tracking-wider mt-0.5 truncate">{selectedPatient?.full_name}</p>
          </div>

          {/* Form */}
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            <div className="space-y-1">
              <Label className="uppercase text-[9px] font-bold tracking-wider text-slate-500 ml-1">Nome Completo do Paciente</Label>
              <div className="relative">
                <Input
                  value={selectedPatient?.full_name || ""}
                  onChange={e => setSelectedPatient({ ...selectedPatient, full_name: e.target.value.toUpperCase() })}
                  className="h-11 bg-white border-slate-200 rounded-xl text-xs font-bold text-slate-700 uppercase focus:border-teal-400 outline-none pr-10"
                />
                <User className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-300" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <Label className="uppercase text-[9px] font-bold tracking-wider text-slate-500 ml-1">CPF</Label>
                <Input
                  value={selectedPatient?.cpf || ""}
                  onChange={e => setSelectedPatient({ ...selectedPatient, cpf: e.target.value })}
                  className="h-11 bg-white border-slate-200 rounded-xl text-xs font-bold text-slate-700 text-center focus:border-teal-400 outline-none"
                  placeholder="000.000.000-00"
                />
              </div>
              <div className="space-y-1">
                <Label className="uppercase text-[9px] font-bold tracking-wider text-slate-500 ml-1">Cartão SUS</Label>
                <Input
                  value={selectedPatient?.sus || ""}
                  onChange={e => setSelectedPatient({ ...selectedPatient, sus: e.target.value })}
                  className="h-11 bg-white border-slate-200 rounded-xl text-xs font-bold text-slate-700 text-center focus:border-teal-400 outline-none"
                  placeholder="000 0000 0000 0000"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="uppercase text-[9px] font-bold tracking-wider text-slate-500 ml-1">Data de Nascimento</Label>
              <Input
                type="date"
                value={selectedPatient?.data_nascimento || ""}
                onChange={e => setSelectedPatient({ ...selectedPatient, data_nascimento: e.target.value })}
                className="h-11 bg-white border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:border-teal-400 outline-none"
              />
            </div>

            <div className="space-y-1">
              <Label className="uppercase text-[9px] font-bold tracking-wider text-slate-500 ml-1">Município de Residência</Label>
              <Input
                value={selectedPatient?.municipio || ""}
                onChange={e => setSelectedPatient({ ...selectedPatient, municipio: e.target.value.toUpperCase() })}
                placeholder="EX: IMPERATRIZ"
                className="h-11 bg-white border-slate-200 rounded-xl text-xs font-bold text-slate-700 uppercase focus:border-teal-400 outline-none"
              />
            </div>

            <div className="p-4 bg-slate-100 rounded-xl border border-slate-200">
              <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500 mb-1">ID Sistema Core</p>
              <p className="text-[10px] font-bold text-slate-600 truncate">{selectedPatient?.id}</p>
            </div>
          </div>

          {/* Footer */}
          <div className="p-6 border-t border-slate-100 bg-white shrink-0 flex gap-3">
            <Button
              variant="outline"
              onClick={() => setIsEditing(false)}
              className="flex-1 h-11 rounded-xl font-bold uppercase text-[10px] tracking-wider text-slate-500 border-slate-200 hover:bg-slate-50"
            >
              Descartar
            </Button>
            <Button
              onClick={savePatient}
              disabled={isSaving}
              className="flex-1 h-11 rounded-xl bg-teal-500 hover:bg-teal-600 text-white font-bold uppercase text-[10px] tracking-wider shadow-sm"
            >
              {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Save className="h-4 w-4 mr-1.5" />Salvar alterações</>}
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}
