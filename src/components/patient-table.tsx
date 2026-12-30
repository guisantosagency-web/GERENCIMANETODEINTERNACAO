"use client"

import { useState, useMemo, useEffect, useRef } from "react"
import type { Patient } from "@/lib/data"
import { useAuth } from "@/lib/auth-context"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { BedDouble } from "lucide-react"
import { FichaInternacaoModal } from "./ficha-internacao-modal"
import { cn } from "@/lib/utils"
import { Grade, Bloco, PainelLateral, ICONES } from "@/components/pagina"
import { Listagem, SeloStatus, type VazioListagem } from "@/components/listagem"
import { confirmar } from "@/lib/feedback"

interface PatientTableProps {
  patients: Patient[]
  onEdit?: (patient: Patient) => void
  showActions?: boolean
  search: string
  carregando?: boolean
  destaque?: string | null
  /** Muda quando os filtros da tela mudam: a lista volta à página 1. */
  chaveFiltro?: string
  vazio?: VazioListagem
  /** Título, busca e filtros mostrados no topo do cartão da lista. */
  cabecalho?: React.ReactNode
}

// Número do prontuário (ex: P10109/26 -> 10109)
const getProntuarioNum = (pront: string) => {
  const match = pront.match(/P(\d+)/)
  return match ? parseInt(match[1]) : 0
}

// A idade já vem como "27 ANOS" em parte dos registros
const anos = (idade: unknown) => /^\d+$/.test(String(idade ?? "").trim()) ? `${idade} anos` : String(idade || "Idade não informada").toLowerCase()

const tipoLeito = (leito: string) => {
  const l = (leito || "").toUpperCase()
  if (l.includes("UTI")) return "perigo" as const
  if (l.includes("ALA")) return "marca" as const
  return "neutro" as const
}

/** "dd/mm/aaaa" ou "dd.mm.aa" + hora, em formato comparável. */
const chaveEntrada = (p: Patient) => {
  const [d = "", m = "", a = ""] = (p.data || "").split(/[./]/)
  return a ? `${a.length === 2 ? `20${a}` : a}-${m.padStart(2, "0")}-${d.padStart(2, "0")} ${p.horario || ""}` : ""
}

export function PatientTable({ patients, onEdit, showActions = true, search, carregando, destaque, chaveFiltro, vazio, cabecalho }: PatientTableProps) {
  const [selectedId, setSelectedId] = useState<Patient["id"] | null>(null)
  // Derivado da lista: o painel acompanha edições e exclusões
  const selectedPatient = patients.find(p => p.id === selectedId) ?? null
  const [isDetailsOpen, setIsDetailsOpen] = useState(false)
  const painelRef = useRef<HTMLDivElement>(null)
  const confirmando = useRef(false)
  const [excluindoId, setExcluindoId] = useState<Patient["id"] | null>(null)
  const { deletePatient } = useAuth()

  const filteredPatients = useMemo(() => {
    let filtered = patients
    if (search) {
      const s = search.toLowerCase()
      filtered = patients.filter(
        (p) =>
          (p.paciente || "").toLowerCase().includes(s) ||
          (p.prontuario || "").toLowerCase().includes(s) ||
          (p.procedimento || "").toLowerCase().includes(s) ||
          (p.cidadeOrigem || "").toLowerCase().includes(s) ||
          (p.telefone && p.telefone.includes(s)) ||
          (p.cpf && p.cpf.includes(s)),
      )
    }

    // Ordenar por número de prontuário e ordem
    return [...filtered].sort((a, b) => {
      const numA = getProntuarioNum(a.prontuario || "")
      const numB = getProntuarioNum(b.prontuario || "")
      if (numA !== numB) return numA - numB
      return (Number(a.ordem) || 0) - (Number(b.ordem) || 0)
    })
  }, [patients, search])

  // Número de sequência na ordem padrão (prontuário)
  const numeros = useMemo(() => new Map(filteredPatients.map((p, i) => [p.id, i + 1])), [filteredPatients])

  const excluir = async (patient: Patient) => {
    if (confirmando.current || excluindoId !== null) return
    confirmando.current = true
    const ok = await confirmar({
      titulo: "Excluir registro",
      mensagem: `Excluir permanentemente o registro de ${patient.paciente} (prontuário ${patient.prontuario || "não informado"})? Esta ação não pode ser desfeita.`,
      confirmarTexto: "Excluir registro",
      perigo: true,
    })
    confirmando.current = false
    if (!ok) return
    setExcluindoId(patient.id)
    try {
      // Sem aviso de sucesso: deletePatient não informa se o banco recusou a exclusão
      await deletePatient(patient.id)
    } finally {
      setExcluindoId(null)
    }
  }

  const handleOpenDetails = (patient: Patient) => {
    setSelectedId(patient.id)
    setIsDetailsOpen(true)
  }

  // Abaixo do xl o painel fica depois da lista; rola até ele ao abrir
  useEffect(() => {
    if (isDetailsOpen && window.innerWidth < 1280) painelRef.current?.scrollIntoView({ block: "start" })
  }, [isDetailsOpen, selectedId])

  const aberto = isDetailsOpen && !!selectedPatient

  // Esc fecha o painel, sem atropelar diálogos abertos por cima
  useEffect(() => {
    if (!aberto) return
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || confirmando.current) return
      setIsDetailsOpen(false)
    }
    window.addEventListener("keydown", aoTeclar)
    return () => window.removeEventListener("keydown", aoTeclar)
  }, [aberto])

  return (
    <Grade>
      <Bloco largura={aberto ? 8 : 12}>
        <div id="lista-internacoes" className="scroll-mt-20 overflow-hidden rounded-3xl bg-card space-y-0">
        {cabecalho}
        <Listagem<Patient>
          className="rounded-none border-0 border-t"
          rotulo="Internações"
          itens={filteredPatients}
          chave={(p) => String(p.id)}
          nome={(p) => p.paciente || "Sem nome"}
          ordenarPorNome
          meta={(p) => (
            <>
              <span className="block">Nº {numeros.get(p.id)} · Pront. {p.prontuario} · {anos(p.idade)} · {p.sexo}</span>
              <span className="block">CPF {p.cpf || "-"}</span>
            </>
          )}
          colunas={[
            {
              id: "entrada", titulo: "Entrada", valor: chaveEntrada,
              celula: (p) => <><span className="block whitespace-nowrap">{p.data}</span><span className="block text-xs text-muted-foreground">{p.horario}</span></>,
            },
            {
              id: "origem", titulo: "Origem", prioridade: 2, valor: (p) => p.cidadeOrigem,
              celula: (p) => <><span className="block">{p.cidadeOrigem || "-"}</span><span className="block text-xs text-muted-foreground">{p.procedencia}</span></>,
            },
            {
              id: "leito", titulo: "Leito", valor: (p) => p.leito,
              celula: (p) => p.leito
                ? <SeloStatus rotulo={p.leito} tom={tipoLeito(p.leito)} className="whitespace-normal" />
                : <span className="text-muted-foreground">-</span>,
            },
          ]}
          acoesExtras={(p) => <FichaInternacaoModal patient={p} />}
          acoes={(p) => [
            { rotulo: "Ver detalhes", icon: ICONES.ver, onClick: () => handleOpenDetails(p) },
            ...(showActions && onEdit ? [{ rotulo: "Editar", icon: ICONES.editar, onClick: () => onEdit(p) }] : []),
            ...(showActions ? [{ rotulo: "Excluir", icon: ICONES.excluir, perigo: true, ocupado: excluindoId === p.id, desabilitado: excluindoId !== null, onClick: () => excluir(p) }] : []),
          ]}
          onAbrir={handleOpenDetails}
          selecionado={aberto ? String(selectedId) : null}
          destaque={destaque}
          porPagina={15}
          chaveFiltro={`${search}|${chaveFiltro ?? ""}`}
          carregando={carregando}
          vazio={vazio ?? { titulo: "Nenhum resultado encontrado", dica: "Ajuste os filtros ou a busca." }}
        />
        </div>
      </Bloco>

      {aberto && selectedPatient && (
        <Bloco largura={4} className="md:col-span-12 xl:col-span-4 xl:self-stretch">
          <div ref={painelRef} className="scroll-mt-20 h-full">
            <PainelLateral
              icon={ICONES.paciente}
              titulo="Detalhes do paciente"
              detalhe="Dados clínicos e administrativos da internação."
              onFechar={() => setIsDetailsOpen(false)}
              rodape={<Button variant="outline" onClick={() => setIsDetailsOpen(false)}>Fechar</Button>}
            >
              <dl className="grid grid-cols-2 gap-4">
                {[
                  { label: "Paciente", value: selectedPatient.paciente, full: true, highlight: true },
                  { label: "Prontuário", value: selectedPatient.prontuario, badge: true },
                  { label: "CPF", value: selectedPatient.cpf || "-" },
                  { label: "Data Nasc.", value: selectedPatient.dataNascimento },
                  { label: "Idade", value: anos(selectedPatient.idade) },
                  { label: "Sexo", value: selectedPatient.sexo },
                  { label: "Cartão SUS", value: selectedPatient.sus || "-" },
                  { label: "Telefone", value: selectedPatient.telefone || "-" },
                  { label: "Cidade Origem", value: selectedPatient.cidadeOrigem },
                  { label: "Estado", value: selectedPatient.estado },
                  { label: "Internação", value: `${selectedPatient.data} às ${selectedPatient.horario}` },
                  { label: "Leito Atual", value: selectedPatient.leito, badge: true, urgente: tipoLeito(selectedPatient.leito) === "perigo" },
                  { label: "Procedência", value: selectedPatient.procedencia },
                  { label: "Destino", value: selectedPatient.destino },
                  { label: "Médico Resp.", value: selectedPatient.medico },
                  { label: "Recepcionista", value: selectedPatient.recepcionista },
                  { label: "Procedimento", value: selectedPatient.procedimento, full: true },
                ].map((item) => (
                  <div key={item.label} className={cn("min-w-0", item.full && "col-span-2")}>
                    <dt className="text-xs text-muted-foreground">{item.label}</dt>
                    <dd className="mt-0.5 break-words">
                      {item.badge ? (
                        <Badge variant={item.urgente ? "destructive" : "outline"} className="gap-1 whitespace-normal">
                          {item.label === "Leito Atual" && <BedDouble aria-hidden className="h-3 w-3" />}
                          {item.value}
                        </Badge>
                      ) : (
                        <span className={cn("text-sm font-medium text-foreground", item.highlight && "text-lg font-semibold")}>
                          {item.value}
                        </span>
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            </PainelLateral>
          </div>
        </Bloco>
      )}
    </Grade>
  )
}
