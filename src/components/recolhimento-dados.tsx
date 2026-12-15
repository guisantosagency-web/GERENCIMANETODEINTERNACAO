"use client"

import { useEffect, useMemo, useState } from "react"
import { Check, ClipboardList, Loader2, RotateCcw, Save } from "lucide-react"
import { useAuth, type Consultation } from "@/lib/auth-context"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ListaBusca } from "@/components/lista-busca"
import { fetchMunicipiosByEstado } from "@/lib/ibge"
import { avisar } from "@/lib/feedback"
import { cn } from "@/lib/utils"

// Bloco "Recolhimento de dados" de uma consulta no Quadro de Controle.
// A recepcionista preenche direto, sem entrar em modo de edição; o botão Salvar
// aparece quando algo mudou. Procedência e município são listas com busca,
// como no cadastro de internação.

const ESTADO_PADRAO = "MA"
const RESIDENCIA = "RESIDÊNCIA"

// Municípios do IBGE: busca uma vez e reaproveita em todos os cartões
const municipiosCache = new Map<string, Promise<string[]>>()
export function carregarMunicipios(uf: string = ESTADO_PADRAO) {
  let promessa = municipiosCache.get(uf)
  if (!promessa) {
    promessa = fetchMunicipiosByEstado(uf).then((lista) => {
      if (lista.length === 0) municipiosCache.delete(uf) // tenta de novo na próxima vez
      return lista
    })
    municipiosCache.set(uf, promessa)
  }
  return promessa
}

type Campos = Pick<Consultation, "sisreg" | "birth_date" | "procedencia" | "municipio" | "destination">

const DESTINOS = [
  { value: "Alta", label: "Alta" },
  { value: "Retorno", label: "Retorno" },
  { value: "Aviso Cirurgico", label: "Aviso Cirúrgico" },
  { value: "Falta", label: "Falta" },
]

function camposDe(c: Consultation): Campos {
  return {
    sisreg: c.sisreg || "",
    birth_date: (c.birth_date || "").slice(0, 10),
    procedencia: c.procedencia || "",
    municipio: c.municipio || "",
    destination: c.destination || "",
  }
}

export function RecolhimentoDados({ consultation }: { consultation: Consultation }) {
  const { procedencias, updateConsultation } = useAuth()
  const original = useMemo(() => camposDe(consultation), [consultation])
  const [form, setForm] = useState<Campos>(original)
  const [salvando, setSalvando] = useState(false)
  const [salvo, setSalvo] = useState(false)
  const [municipios, setMunicipios] = useState<string[]>([])
  const [carregandoMunicipios, setCarregandoMunicipios] = useState(true)

  // Se a consulta mudar por fora (outra aba, edição), recomeça do valor salvo
  useEffect(() => { setForm(original) }, [original])

  useEffect(() => {
    let vivo = true
    carregarMunicipios().then((l) => { if (vivo) { setMunicipios(l); setCarregandoMunicipios(false) } })
    return () => { vivo = false }
  }, [])

  const opcoesProcedencia = useMemo(() => {
    const nomes = procedencias.map((p) => p.name.toUpperCase()).filter((n) => n !== RESIDENCIA && n !== "RESIDENCIA")
    return [RESIDENCIA, ...[...new Set(nomes)].sort((a, b) => a.localeCompare(b))]
  }, [procedencias])

  const alterado = (Object.keys(form) as (keyof Campos)[]).some((k) => (form[k] || "") !== (original[k] || ""))
  const mudar = (campo: keyof Campos, valor: string) => {
    setForm((f) => ({ ...f, [campo]: valor }))
    setSalvo(false)
  }

  const salvar = async () => {
    setSalvando(true)
    try {
      const destino = form.destination || ""
      // Destino define o status, como já funcionava: Falta -> Falta, outros -> Atendido
      const status = destino !== (consultation.destination || "")
        ? destino === "Falta" ? "Falta" : destino ? "Atendido" : consultation.status
        : consultation.status
      await updateConsultation({
        ...consultation,
        sisreg: form.sisreg || "",
        birth_date: form.birth_date || undefined,
        procedencia: form.procedencia || "",
        municipio: form.municipio || "",
        destination: destino,
        status,
      })
      setSalvo(true)
      avisar(`Dados de ${consultation.patient_name} salvos.`, "sucesso")
    } catch {
      avisar("Não foi possível salvar os dados. Verifique a conexão e tente de novo.", "erro")
    } finally {
      setSalvando(false)
    }
  }

  const campoBase = "h-10 rounded-xl bg-white/70"

  return (
    <div className={cn(
      "p-5 rounded-2xl border space-y-4 transition-colors",
      alterado ? "bg-amber-50/40 border-amber-200" : "bg-accent/20 border-border/40",
    )}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-primary font-black uppercase text-xs tracking-widest">
          <ClipboardList className="h-4 w-4" />
          Recolhimento de dados
          {alterado && <span className="ml-1 normal-case tracking-normal font-semibold text-[11px] text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">não salvo</span>}
          {!alterado && salvo && (
            <span className="ml-1 normal-case tracking-normal font-semibold text-[11px] text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full inline-flex items-center gap-1">
              <Check className="h-3 w-3" /> salvo
            </span>
          )}
        </div>
        {alterado && (
          <div className="flex items-center gap-2 animate-in fade-in slide-in-from-right-2 duration-200">
            <button
              type="button"
              onClick={() => setForm(original)}
              disabled={salvando}
              className="h-9 px-3 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 inline-flex items-center gap-1.5 transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Desfazer
            </button>
            <button
              type="button"
              onClick={salvar}
              disabled={salvando}
              className="h-9 px-4 rounded-xl text-xs font-semibold text-white bg-primary hover:opacity-90 inline-flex items-center gap-1.5 shadow-sm transition-all active:scale-[0.98] disabled:opacity-60"
            >
              {salvando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              {salvando ? "Salvando" : "Salvar dados"}
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="space-y-1.5">
          <Label className="text-[10px] font-bold uppercase text-muted-foreground ml-1">SISREG</Label>
          <Input
            className={campoBase}
            value={form.sisreg || ""}
            onChange={(e) => mudar("sisreg", e.target.value)}
            placeholder="Nº da solicitação"
          />
        </div>
        <div className="space-y-1.5">
          <Label className="text-[10px] font-bold uppercase text-muted-foreground ml-1">Data nasc.</Label>
          <Input
            type="date"
            className={campoBase}
            value={form.birth_date || ""}
            max={new Date().toISOString().slice(0, 10)}
            onChange={(e) => mudar("birth_date", e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label className="text-[10px] font-bold uppercase text-muted-foreground ml-1">Procedência</Label>
          <ListaBusca
            valor={form.procedencia || ""}
            opcoes={opcoesProcedencia}
            onChange={(v) => mudar("procedencia", v)}
            placeholder="Selecione a unidade"
            buscaPlaceholder="Buscar unidade..."
            vazio="Nenhuma unidade encontrada."
            className="h-10"
            largura={380}
          />
        </div>
        <div className="space-y-1.5">
          <Label className="text-[10px] font-bold uppercase text-muted-foreground ml-1">Município</Label>
          <ListaBusca
            valor={form.municipio || ""}
            opcoes={municipios}
            onChange={(v) => mudar("municipio", v)}
            placeholder="Buscar município"
            buscaPlaceholder="Digite o nome..."
            vazio="Nenhum município encontrado."
            carregando={carregandoMunicipios}
            className="h-10"
          />
        </div>
        <div className="space-y-1.5">
          <Label className="text-[10px] font-bold uppercase text-muted-foreground ml-1">Destino</Label>
          <Select value={form.destination || ""} onValueChange={(v) => mudar("destination", v)}>
            <SelectTrigger className={cn(campoBase, "w-full !h-10 font-semibold")}>
              <SelectValue placeholder="Selecione..." />
            </SelectTrigger>
            <SelectContent>
              {DESTINOS.map((d) => <SelectItem key={d.value} value={d.value}>{d.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>
    </div>
  )
}
