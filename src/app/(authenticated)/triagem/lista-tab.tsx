"use client"

import { useState, useEffect, useMemo } from "react"
import { createBrowserClient } from "@supabase/ssr"
import { 
  Search, 
  CheckCircle2, 
  XCircle,
  Printer,
  Pencil,
  Trash2,
  Plus,
  AlertTriangle,
  Megaphone,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle,
  DialogFooter
} from "@/components/ui/dialog"
import { format, differenceInYears, parseISO } from "date-fns"
import { useAuth } from "@/lib/auth-context"
import { chamarTriagem } from "@/lib/chamar-triagem"
import { useRef } from "react"

import { avisar, confirmar } from "@/lib/feedback"
import { BotaoOcupado, Listagem, SeloStatus, useDestaque } from "@/components/listagem"
import { FOCO, Secao, campoSelect } from "@/components/central-dashboards/ui"
import { Bloco, Grade, ICONES, PainelLateral } from "@/components/pagina"
import { cn } from "@/lib/utils"
import { SimNao } from "./sim-nao"
import { FaixaStatus } from "./faixa"
const ROTULO = "text-sm font-medium text-secondary-foreground"

export default function ListaTab() {
  const supabase = useMemo(() => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!), [])
  const [loading, setLoading] = useState(true)
  const [records, setRecords] = useState<any[]>([])
  const [searchTerm, setSearchTerm] = useState("")
  const printRef = useRef<HTMLDivElement>(null)
  const [printingRecord, setPrintingRecord] = useState<any>(null)
  const [editingRecord, setEditingRecord] = useState<any>(null)
  const [isUpdating, setIsUpdating] = useState(false)
  const { logos, user } = useAuth()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const painelRef = useRef<HTMLDivElement>(null)
  const [erroCarga, setErroCarga] = useState(false)
  const [alterandoId, setAlterandoId] = useState<string | null>(null)
  const [excluindoId, setExcluindoId] = useState<string | null>(null)
  const [erroNome, setErroNome] = useState(false)
  const [destaque, destacar] = useDestaque()

  // Abaixo do xl o painel fica sob a lista: leva a tela até ele
  useEffect(() => {
    if (selectedId && window.innerWidth < 1280) painelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
  }, [selectedId])

  const CHECKLIST_ITEMS = [
    { id: "lab", label: "Exames de Laboratório de Análises Clínicas" },
    { id: "rx", label: "Exames de imagem Radiografia" },
    { id: "risco", label: "Risco Cirúrgico" },
    { id: "tomografia", label: "Tomografia" },
    { id: "hemo", label: "Solicitação de Hemocomponentes" },
    { id: "opme", label: "OPME (Ambulatório)" },
    { id: "vacina", label: "Carteira de Vacinação" },
    { id: "resp", label: "Problemas Respiratórios" },
    { id: "diabetes", label: "Diabetes" },
    { id: "hipertensao", label: "Hipertensos" },
    { id: "medicamentos", label: "Uso de Medicamentos Contínuos" },
    { id: "alergias", label: "Possui Alergias?" },
    { id: "outros", label: "Outros" },
  ]

  useEffect(() => {
    fetchRecords()
  }, [])

  const fetchRecords = async () => {
    setLoading(true)
    setErroCarga(false)
    try {
      const { data, error } = await supabase
        .from("surgery_triage")
        .select("*")
        .order("created_at", { ascending: false })

      if (error) setErroCarga(true)
      else setRecords(data || [])
    } catch {
      setErroCarga(true)
    } finally {
      setLoading(false)
    }
  }

  const toggleLaunched = async (id: string, currentStatus: boolean) => {
    if (alterandoId) return
    setAlterandoId(id)
    try {
      const { error } = await supabase
        .from("surgery_triage")
        .update({ is_launched: !currentStatus })
        .eq("id", id)

      if (error) {
        avisar("Não foi possível atualizar o status: " + error.message, "erro")
        return
      }
      setRecords(prev => prev.map(r => r.id === id ? { ...r, is_launched: !currentStatus } : r))
      destacar(id)
      avisar(`Status atualizado para ${!currentStatus ? 'Lançado' : 'Não Lançado'}`, "sucesso")
    } catch {
      avisar("Não foi possível atualizar o status. Verifique a conexão.", "erro")
    } finally {
      setAlterandoId(null)
    }
  }

  const generateFichaPDF = (ficha: any) => {
    // O texto digitado entra no HTML da impressão: escapa para não quebrar a página
    const record = JSON.parse(JSON.stringify(ficha), (_, v) => typeof v === "string" ? v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;") : v)
    const printWindow = window.open("", "_blank")
    if (!printWindow) {
      avisar("Libere os pop-ups do navegador para imprimir a ficha.", "aviso")
      return
    }

    const logoSection = `
      <div style="text-align: center; margin-bottom: 5px; border-bottom: 1.5px solid #000; padding-bottom: 5px;">
        <div style="border: 1px solid #000; border-radius: 6px; padding: 5px; margin-bottom: 5px; display: flex; justify-content: center; align-items: center; gap: 20px; background-color: #fcfcfc; height: 60px; box-sizing: border-box;">
          ${logos.logo_hto ? `<img src="${logos.logo_hto}" style="height: 100%; width: auto; object-fit: contain;"/>` : ""}
          ${logos.logo_instituto ? `<img src="${logos.logo_instituto}" style="height: 85%; width: auto; object-fit: contain;"/>` : ""}
          ${logos.logo_maranhao ? `<img src="${logos.logo_maranhao}" style="height: 80%; width: auto; object-fit: contain;"/>` : ""}
          ${logos.logo_sus ? `<img src="${logos.logo_sus}" style="height: 80%; width: auto; object-fit: contain;"/>` : ""}
        </div>
        <div style="line-height: 1.1;">
          <h1 style="font-size: 11pt; margin: 0; text-transform: uppercase; font-weight: 900; color: #000;">Hospital de Traumatologia e Ortopedia - CAXIAS</h1>
          <p style="margin: 2px 0 0 0; font-size: 10pt; font-weight: 700; color: #000;">Checklist Pré-Operatório - Triagem Cirúrgica</p>
        </div>
      </div>
    `

    const checklistContent = CHECKLIST_ITEMS.map((item) => {
      const data = record.checklist_data?.[item.id] || { sim: false, entries: [{ motivo: "" }] }
      const entries = data.entries || [{ motivo: data.motivo || "" }]
      
      return `
        <div style="margin-bottom: 4px; border: 1px solid #000; padding: 4px 8px; border-radius: 4px; page-break-inside: avoid;">
          <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #eee; padding-bottom: 2px; margin-bottom: 2px;">
            <div style="font-weight: 900; text-transform: uppercase; font-size: 7.5pt;">${item.label}</div>
            <div style="font-weight: 700; font-size: 7.5pt;">
              STATUS: [ ${data.sim ? 'X' : '&nbsp;&nbsp;'} ] SIM &nbsp;&nbsp; [ ${!data.sim ? 'X' : '&nbsp;&nbsp;'} ] NÃO
            </div>
          </div>
          ${entries.map((e: any) => e.motivo ? `
            <div style="display: flex; gap: 10px; font-size: 7pt; margin-top: 2px;">
              <div style="flex: 1;"><span style="font-weight: 800;">DESCRIÇÃO:</span> ${e.motivo}</div>
            </div>
          ` : '').join('')}
        </div>
      `
    }).join('')

    const nirContent = `
      <div style="margin-top: 5px; border: 1px solid #000; border-radius: 6px; padding: 6px 10px; page-break-inside: avoid;">
        <div style="text-align: center; font-weight: 900; text-transform: uppercase; font-size: 9pt; border-bottom: 1px solid #000; padding-bottom: 4px; margin-bottom: 6px; letter-spacing: 1px;">
          Núcleo Interno de Regulação - NIR
        </div>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 4px 12px; font-size: 8pt;">
          <div style="grid-column: span 2; border-bottom: 1px solid #eee; padding-bottom: 2px;"><span style="font-weight: 900; text-transform: uppercase;">Procedência:</span> ${record.nir_data?.procedencia || '________________'}</div>
          <div style="border-bottom: 1px solid #eee; padding-bottom: 2px;"><span style="font-weight: 900; text-transform: uppercase;">Contato:</span> ${record.nir_data?.nome_contato || '________________'}</div>
          <div style="border-bottom: 1px solid #eee; padding-bottom: 2px;"><span style="font-weight: 900; text-transform: uppercase;">Data Cirurgia:</span> ${record.nir_data?.data_cirurgia ? format(parseISO(record.nir_data.data_cirurgia), 'dd/MM/yyyy') : '____/____/_______'}</div>
          <div style="grid-column: span 2; border-bottom: 1px solid #eee; padding-bottom: 2px;"><span style="font-weight: 900; text-transform: uppercase;">Procedimento:</span> ${record.nir_data?.procedimento || '________________'}</div>
          <div style="border-bottom: 1px solid #eee; padding-bottom: 2px;"><span style="font-weight: 900; text-transform: uppercase;">Cirurgião:</span> ${record.nir_data?.cirurgiao || '________________'}</div>
          <div style="border-bottom: 1px solid #eee; padding-bottom: 2px;"><span style="font-weight: 900; text-transform: uppercase;">OPME:</span> ${record.nir_data?.opme_nir || '________________'}</div>
          
          <div style="grid-column: span 2; margin-top: 4px; border-bottom: 1px solid #eee; padding-bottom: 2px;">
            <span style="font-weight: 900; text-transform: uppercase;">Uso de Anticoagulante:</span> ${record.checklist_data?.faz_uso_anticoagulantes ? `SIM (${record.checklist_data.faz_uso_anticoagulantes_desc || 'SEM DESCRIÇÃO'})` : 'NÃO'}
          </div>

          <div style="grid-column: span 2; border: 1px solid #ccc; padding: 6px; min-height: 35px; margin-top: 4px; border-radius: 4px;">
            <span style="font-weight: 900; text-transform: uppercase; font-size: 7.5pt; font-style: italic;">Observações da Triagem/NIR:</span><br/>
            <span style="font-size: 7.5pt;">${record.obs || 'NENHUMA OBSERVAÇÃO REGISTRADA.'}</span>
          </div>
        </div>
      </div>
    `

    const content = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Checklist de Triagem - ${record.patient_name}</title>
        <style>
          @page { size: A4; margin: 4mm 6mm; }
          body { font-family: 'Arial', sans-serif; font-size: 8pt; color: #000; line-height: 1.1; margin: 0; padding: 0; -webkit-print-color-adjust: exact; }
          .header-info { display: flex; justify-content: space-between; margin-bottom: 6px; border-bottom: 1.5px solid #000; padding-bottom: 4px; font-weight: 900; text-transform: uppercase; font-size: 9pt; }
          .patient-box { margin-bottom: 8px; border: 1.5px solid #000; border-radius: 6px; padding: 8px; background-color: #f9f9f9; }
          .row { display: flex; margin-bottom: 3px; }
          .label { font-weight: 900; text-transform: uppercase; min-width: 80px; font-size: 7.5pt; }
          .value { font-weight: 500; font-size: 8.5pt; border-bottom: 1px solid #eee; flex: 1; }
          .footer-section { margin-top: 12px; display: flex; justify-content: space-between; gap: 40px; }
          .sign-box { border-top: 1px solid #000; padding-top: 4px; width: 45%; text-align: center; font-weight: 900; text-transform: uppercase; font-size: 7pt; line-height: 1.2; }
          .dev-credit { position: fixed; bottom: 3mm; right: 6mm; font-size: 6px; color: #999; font-weight: 700; }
        </style>
      </head>
      <body>
        ${logoSection}
        
        <div class="header-info">
          <span>Prontuário de Triagem Cirúrgica</span>
          <span>DATA: ${format(new Date(record.created_at), 'dd/MM/yyyy')}</span>
        </div>

        <div class="patient-box">
          <div class="row">
            <span class="label">Paciente:</span> <span class="value" style="font-weight: 900; font-size: 11pt;">${record.patient_name}</span>
          </div>
          <div class="row">
            <div style="flex: 1; display: flex;"><span class="label">CPF:</span> <span class="value">${maskCPF(record.cpf)}</span></div>
            <div style="flex: 1; display: flex;"><span class="label">CNS:</span> <span class="value">${record.sus}</span></div>
          </div>
          <div class="row">
            <div style="flex: 1; display: flex;"><span class="label">DN:</span> <span class="value">${record.data_nascimento ? format(parseISO(record.data_nascimento), 'dd/MM/yyyy') : '---'}</span></div>
            <div style="flex: 1; display: flex;"><span class="label">Idade:</span> <span class="value">${record.data_nascimento ? differenceInYears(new Date(), parseISO(record.data_nascimento)) + ' ANOS' : '---'}</span></div>
          </div>
          <div class="row">
             <div style="flex: 1; display: flex;"><span class="label">Tipagem:</span> <span class="value">${record.tipagem_sanguinea || '---'}</span></div>
             <div style="flex: 1; display: flex;"><span class="label">Contato:</span> <span class="value">${record.contato || '---'}</span></div>
          </div>
        </div>

        ${checklistContent}
        
        ${nirContent}

        <div class="footer-section">
          <div class="sign-box">
             ${record.recepcionista || '________________'}<br/>
             ASSINATURA DO RESPONSÁVEL
          </div>
          <div class="sign-box">
             ASSINATURA DO PACIENTE / RESPONSÁVEL<br/>
             <span style="font-size: 6.5pt; font-weight: 400; normal-case;">Declaro estar ciente das orientações pré-operatórias recebidas.</span>
          </div>
        </div>

        <div class="dev-credit">HTO CAXIAS - SISTEMA DE GERENCIAMENTO DE INTERNAÇÃO - DESENVOLVIDO POR AVERO AGENCY</div>
      </body>
      </html>
    `

    printWindow.document.write(content)
    printWindow.document.close()
    setTimeout(() => { printWindow.print() }, 500)
  }

  const handlePrint = (record: any) => {
    generateFichaPDF(record)
  }

  const handleDelete = async (id: string) => {
    if (!(await confirmar("Deseja realmente excluir este atendimento? Esta ação não pode ser desfeita."))) return

    setExcluindoId(id)
    try {
      const { error } = await supabase
        .from("surgery_triage")
        .delete()
        .eq("id", id)

      if (error) {
        avisar("Erro ao excluir: " + error.message, "erro")
      } else {
        setRecords(prev => prev.filter(r => r.id !== id))
        setSelectedId(atual => atual === id ? null : atual)
        avisar("Atendimento excluído com sucesso", "sucesso")
      }
    } catch {
      avisar("Não foi possível excluir. Verifique a conexão.", "erro")
    } finally {
      setExcluindoId(null)
    }
  }

  const handleUpdate = async () => {
    if (!editingRecord || isUpdating) return
    if (!editingRecord.patient_name?.trim()) { setErroNome(true); return }
    setIsUpdating(true)

    try {
    const { error } = await supabase
      .from("surgery_triage")
      .update({
        patient_name: editingRecord.patient_name.toUpperCase(),
        cpf: editingRecord.cpf.replace(/\D/g, ""),
        sus: editingRecord.sus,
        contato: editingRecord.contato,
        data_nascimento: editingRecord.data_nascimento || null,
        tipagem_sanguinea: editingRecord.tipagem_sanguinea,
        checklist_data: editingRecord.checklist_data,
        obs: editingRecord.obs
      })
      .eq("id", editingRecord.id)

    if (error) {
      avisar("Erro ao atualizar: " + error.message, "erro")
    } else {
      setRecords(prev => prev.map(r => r.id === editingRecord.id ? editingRecord : r))
      destacar(editingRecord.id)
      avisar("Atendimento atualizado com sucesso", "sucesso")
      setEditingRecord(null)
    }
    } catch {
      avisar("Não foi possível salvar. Verifique a conexão.", "erro")
    } finally {
      setIsUpdating(false)
    }
  }

  const filteredRecords = useMemo(() => {
    return records.filter(r => 
      r.patient_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (/\d/.test(searchTerm) && [r.cpf, r.sus].some(doc => String(doc || "").replace(/\D/g, "").includes(searchTerm.replace(/\D/g, ""))))
    )
  }, [records, searchTerm])

  const maskCPF = (v: string) => {
    if (!v) return ""
    v = v.replace(/\D/g, "")
    return v.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4")
  }

  const selecionado = records.find(r => r.id === selectedId)
  const lancados = records.filter(r => r.is_launched).length

  const statusDe = (lancado: boolean) => lancado
    ? { rotulo: "Lançado no sistema", tom: "sucesso" as const }
    : { rotulo: "Aguardando lançamento", tom: "atencao" as const }

  const acoes = (record: any) => [
    { rotulo: "Chamar no painel", icon: Megaphone, onClick: () => chamarTriagem(record.patient_name) },
    { rotulo: "Editar", icon: Pencil, onClick: () => { setErroNome(false); setEditingRecord(JSON.parse(JSON.stringify(record))) } },
    { rotulo: "Imprimir", icon: Printer, onClick: () => handlePrint(record) },
    { rotulo: record.is_launched ? "Marcar não lançado" : "Marcar lançado", icon: record.is_launched ? XCircle : CheckCircle2, ocupado: alterandoId === record.id, desabilitado: !!alterandoId, onClick: () => toggleLaunched(record.id, record.is_launched) },
    { rotulo: "Excluir", icon: Trash2, perigo: true, ocupado: excluindoId === record.id, desabilitado: !!excluindoId, onClick: () => handleDelete(record.id) },
  ]

  return (
    <div className="space-y-4">
      <Grade>
        <Bloco largura={8}>
          <Secao icon={ICONES.triagem} titulo="Fichas de triagem" detalhe={`${filteredRecords.length} registros`} acao={
            <div className="relative w-full sm:w-72">
              <Search aria-hidden className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                aria-label="Buscar paciente por nome ou CPF"
                placeholder="Buscar paciente por nome ou CPF"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="h-10 rounded-full pl-10 bg-muted border-transparent"
              />
            </div>
          }>
            {!loading && !(erroCarga && records.length === 0) ? (
              <FaixaStatus
                rotulo="Resumo das fichas"
                className="@lg:grid-cols-3"
                itens={[
                  { titulo: "Fichas registradas", valor: records.length, icon: ICONES.triagem },
                  { titulo: "Lançadas no sistema", valor: lancados, icon: ICONES.concluido },
                  { titulo: "Aguardando lançamento", valor: records.length - lancados, icon: ICONES.pendente },
                ]}
              />
            ) : null}
          </Secao>
          <Listagem
            rotulo="Fichas de triagem"
            itens={filteredRecords}
            chave={(r) => String(r.id)}
            nome={(r) => r.patient_name}
            meta={(r) => [maskCPF(r.cpf) || r.sus, r.data_nascimento ? `${differenceInYears(new Date(), parseISO(r.data_nascimento))} anos` : ""].filter(Boolean).join(" · ")}
            ordenarPorNome
            colunas={[{ id: "data", titulo: "Registro", valor: (r) => r.created_at, celula: (r) => format(new Date(r.created_at), "dd/MM/yyyy") }]}
            status={(r) => statusDe(r.is_launched)}
            acoes={acoes}
            onAbrir={(r) => setSelectedId(r.id === selectedId ? null : r.id)}
            selecionado={selectedId}
            destaque={destaque}
            porPagina={15}
            chaveFiltro={searchTerm}
            carregando={loading}
            erro={erroCarga}
            onTentarNovamente={fetchRecords}
            vazio={{
              titulo: searchTerm ? "Nenhum paciente encontrado" : "Nenhuma ficha registrada",
              dica: searchTerm ? "Tente ajustar sua busca." : "As fichas salvas no Checklist aparecem aqui.",
              icon: ICONES.buscar,
              filtros: searchTerm ? [`Busca: ${searchTerm}`] : [],
              acao: searchTerm ? { rotulo: "Limpar busca", onClick: () => setSearchTerm("") } : undefined,
            }}
          />
        </Bloco>

        {!selecionado && (
          <Bloco largura={4} className="md:col-span-12 xl:col-span-4 xl:sticky xl:top-20">
            <Secao icon={ICONES.pendente} titulo="Aguardando lançamento" detalhe="Toque para abrir a ficha">
              {records.some(r => !r.is_launched) ? (
                <ul className="space-y-2">
                  {records.filter(r => !r.is_launched).slice(0, 6).map(r => (
                    <li key={r.id}>
                      <button type="button" onClick={() => setSelectedId(r.id)} className={cn("flex w-full items-center gap-3 rounded-2xl bg-muted p-3 text-left hover:bg-brand-soft", FOCO)}>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-foreground">{r.patient_name}</span>
                          <span className="block text-xs text-muted-foreground">{format(new Date(r.created_at), "dd/MM/yyyy")}</span>
                        </span>
                        <span aria-hidden className="h-8 w-8 shrink-0 grid place-items-center rounded-full bg-card"><ICONES.avancar className="h-4 w-4" /></span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-muted-foreground">{loading ? "Carregando..." : "Nenhuma ficha pendente."}</p>}
            </Secao>
          </Bloco>
        )}

        {selecionado && (
          <Bloco largura={4} className="md:col-span-12 xl:col-span-4 xl:sticky xl:top-20">
            <div ref={painelRef} className="scroll-mt-20">
              <PainelLateral className="xl:static" icon={ICONES.paciente} titulo={selecionado.patient_name} detalhe={`Registrado em ${format(new Date(selecionado.created_at), 'dd/MM/yyyy')}`} onFechar={() => setSelectedId(null)} rodape={acoes(selecionado).map(a => (
                <BotaoOcupado key={a.rotulo} variant="outline" size="sm" ocupado={!!a.ocupado} textoOcupado="Aguarde..." disabled={a.desabilitado} onClick={a.onClick} className={cn(a.perigo && "text-destructive hover:text-destructive")}>
                  <a.icon aria-hidden /> {a.rotulo}
                </BotaoOcupado>
              ))}>
                <SeloStatus {...statusDe(selecionado.is_launched)} />
                  <dl className="grid grid-cols-2 gap-3">
                    {[
                      ["CPF", maskCPF(selecionado.cpf)],
                      ["CNS", selecionado.sus],
                      ["Contato", selecionado.contato],
                      ["Tipagem", selecionado.tipagem_sanguinea],
                      ["Médico", selecionado.medico],
                      ["Responsável", selecionado.recepcionista],
                    ].map(([rotulo, valor]) => (
                      <div key={rotulo} className="min-w-0">
                        <dt className="text-xs text-muted-foreground">{rotulo}</dt>
                        <dd className="text-sm font-medium text-foreground tabular-nums break-words">{valor || "—"}</dd>
                      </div>
                    ))}
                  </dl>
                  <div className="border-t pt-3">
                    <h3 className="mb-2 text-sm font-semibold text-foreground">Itens marcados como Sim</h3>
                    {CHECKLIST_ITEMS.some(i => selecionado.checklist_data?.[i.id]?.sim) ? (
                      <ul className="space-y-2">
                        {CHECKLIST_ITEMS.filter(i => selecionado.checklist_data?.[i.id]?.sim).map(i => {
                          const item = selecionado.checklist_data[i.id]
                          const motivos = (item.entries || [{ motivo: item.motivo }]).map((e: any) => e.motivo).filter(Boolean)
                          return (
                            <li key={i.id} className="flex gap-2 text-sm">
                              <ICONES.confirmar aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                              <span className="min-w-0 break-words"><span className="font-medium text-foreground">{i.label}</span>{motivos.length > 0 && <span className="block text-xs text-muted-foreground">{motivos.join("; ")}</span>}</span>
                            </li>
                          )
                        })}
                      </ul>
                    ) : <p className="text-sm text-muted-foreground">Nenhum item marcado.</p>}
                  </div>
                  {selecionado.checklist_data?.faz_uso_anticoagulantes && (
                    <p className="flex gap-2 text-sm font-semibold text-destructive"><ICONES.alerta aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />Usa anticoagulantes{selecionado.checklist_data.faz_uso_anticoagulantes_desc ? `: ${selecionado.checklist_data.faz_uso_anticoagulantes_desc}` : ""}</p>
                  )}
                  {selecionado.obs && (
                    <div className="border-t pt-3">
                      <h3 className="mb-1 text-sm font-semibold text-foreground">Observações</h3>
                      <p className="text-sm text-muted-foreground break-words whitespace-pre-line">{selecionado.obs}</p>
                    </div>
                  )}
              </PainelLateral>
            </div>
          </Bloco>
        )}
      </Grade>

      {/* Hidden Print Content */}
      {printingRecord && (
        <div className="hidden print:block p-8 font-serif" id="print-area">
          <div className="border-4 border-black p-6 space-y-6">
            <div className="text-center border-b-4 border-black pb-4 mb-6">
              <h1 className="text-2xl font-bold uppercase tracking-tighter">AMBULATÓRIO</h1>
              <div className="flex justify-between items-center mt-2 px-4">
                <span className="text-lg font-bold">Checklist para Agendamento de Cirurgia</span>
                <span className="text-lg">Data: ____/____/_______</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-x-8 gap-y-4 text-sm border-b-4 border-black pb-6">
              <div className="col-span-2 border-b-2 border-black pb-2">
                <span className="font-bold">Nome: </span>{printingRecord.patient_name}
              </div>
              <div className="border-b-2 border-black pb-2">
                <span className="font-bold">CPF: </span>{maskCPF(printingRecord.cpf)}
              </div>
              <div className="border-b-2 border-black pb-2">
                <span className="font-bold">CNS: </span>{printingRecord.sus}
              </div>
              <div className="border-b-2 border-black pb-2">
                <span className="font-bold">D/N: </span>{printingRecord.data_nascimento ? format(parseISO(printingRecord.data_nascimento), 'dd/MM/yyyy') : '____/____/_______'}
                {printingRecord.data_nascimento && (
                  <span className="ml-2 font-bold">({differenceInYears(new Date(), parseISO(printingRecord.data_nascimento))} ANOS)</span>
                )}
              </div>
              <div className="border-b-2 border-black pb-2">
                <span className="font-bold">Tipagem Sanguínea: </span>{printingRecord.tipagem_sanguinea || '________________'}
              </div>
              <div className="col-span-2">
                <span className="font-bold">Contato: </span>{printingRecord.contato || '________________'}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 text-xs border-black pb-6">
              {Object.entries(printingRecord.checklist_data || {}).map(([key, data]: [string, any]) => (
                <div key={key} className="border-2 border-black p-3 rounded-lg flex flex-col gap-1">
                  <div className="flex justify-between items-center border-b border-black/10 pb-1">
                    <span className="font-black text-[10px] uppercase">{key.replace('_', ' ')}</span>
                    <div className="flex gap-4 items-center">
                      <span>( {data.sim ? 'X' : ' '} ) SIM</span>
                      <span>( {!data.sim ? 'X' : ' '} ) NÃO</span>
                      <span className="ml-4">Data: {data.data || '__/__/____'}</span>
                    </div>
                  </div>
                  {data.sim && data.motivo && (
                    <div className="text-[10px] italic">
                      <span className="font-bold">Motivo:</span> {data.motivo}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="mt-8 pt-8 border-t-4 border-black">
              <h2 className="text-xl font-bold text-center uppercase tracking-widest mb-6">NÚCLEO INTERNO DE REGULAÇÃO - NIR</h2>
              <div className="grid grid-cols-2 gap-6 text-sm">
                <div className="col-span-2 border-b-2 border-black py-2">
                  <span className="font-bold uppercase">Procedência: </span>{printingRecord.nir_data?.procedencia || '________________'}
                </div>
                <div className="border-b-2 border-black py-2">
                  <span className="font-bold uppercase">Nome de Contato: </span>{printingRecord.nir_data?.nome_contato || '________________'}
                </div>
                <div className="border-b-2 border-black py-2">
                  <span className="font-bold uppercase">Data da Cirurgia: </span>{printingRecord.nir_data?.data_cirurgia ? format(parseISO(printingRecord.nir_data.data_cirurgia), 'dd/MM/yyyy') : '____/____/_______'}
                </div>
                <div className="col-span-2 border-b-2 border-black py-2">
                  <span className="font-bold uppercase">Procedimento: </span>{printingRecord.nir_data?.procedimento || '________________'}
                </div>
                <div className="border-b-2 border-black py-2">
                  <span className="font-bold uppercase">Cirurgião: </span>{printingRecord.nir_data?.cirurgiao || '________________'}
                </div>
                <div className="border-b-2 border-black py-2">
                  <span className="font-bold uppercase">OPME: </span>{printingRecord.nir_data?.opme_nir || '________________'}
                </div>
                <div className="col-span-2 border-b-2 border-black py-2">
                  <span className="font-bold uppercase">Empresa: </span>{printingRecord.nir_data?.empresa || '________________'}
                </div>
                <div className="col-span-2 border-2 border-black p-4 mt-4 h-32">
                  <span className="font-bold uppercase italic text-xs">Observação: </span>
                  <p className="mt-2">{printingRecord.nir_data?.observacao_nir || printingRecord.obs}</p>
                </div>
              </div>
            </div>

            <div className="mt-16 flex justify-between gap-10 px-4">
              <div className="text-center w-72">
                <div className="border-t-2 border-black pt-2 text-[10px] font-black uppercase">Responsável pelo Preenchimento</div>
              </div>
              <div className="text-center w-[28rem]">
                <div className="border-t-2 border-black pt-2 text-[10px] font-black uppercase leading-tight">
                  Assinatura do Paciente<br/>
                  <span className="text-[8px] font-normal normal-case">Declaro que recebi meus exames e as orientações pré-operatórias</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      
      <style jsx global>{`
        @media print {
          body * {
            visibility: hidden;
          }
          #print-area, #print-area * {
            visibility: visible;
          }
          #print-area {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      {/* Edit Modal */}
      <Dialog open={!!editingRecord} onOpenChange={(o) => !o && setEditingRecord(null)}>
        <DialogContent className="sm:max-w-4xl max-h-[90vh] overflow-y-auto bg-card p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-center sm:justify-start gap-2">
              <Pencil aria-hidden className="h-4 w-4 text-muted-foreground" /> Editar ficha de triagem
            </DialogTitle>
          </DialogHeader>

          {editingRecord && (
            <div className="space-y-5 min-w-0">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900">
                <p className="flex items-center gap-2 text-sm">
                  <AlertTriangle aria-hidden className="h-4 w-4 shrink-0" />
                  Atenção: as alterações serão salvas diretamente no banco de dados.
                </p>
                <Button onClick={() => generateFichaPDF(editingRecord)} variant="outline" size="sm">
                  <Printer aria-hidden /> Pré-visualizar impressão
                </Button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label className={ROTULO}>Nome do paciente</Label>
                    <Input aria-label="Nome do paciente" aria-invalid={erroNome} value={editingRecord.patient_name} onChange={e => { setErroNome(false); setEditingRecord({...editingRecord, patient_name: e.target.value}) }} className="h-10 bg-card" />
                    {erroNome && <p role="alert" className="text-xs font-medium text-destructive">Informe o nome do paciente.</p>}
                  </div>
                  <div className="space-y-1.5">
                    <Label className={ROTULO}>CPF</Label>
                    <Input value={editingRecord.cpf} onChange={e => setEditingRecord({...editingRecord, cpf: e.target.value})} className="h-10 bg-card" />
                  </div>
                  <div className="space-y-1.5">
                    <Label className={ROTULO}>SUS</Label>
                    <Input value={editingRecord.sus} onChange={e => setEditingRecord({...editingRecord, sus: e.target.value})} className="h-10 bg-card" />
                  </div>
                  <div className="space-y-1.5">
                    <Label className={ROTULO}>Tipagem sanguínea</Label>
                    <select
                      value={editingRecord.tipagem_sanguinea}
                      onChange={e => setEditingRecord({...editingRecord, tipagem_sanguinea: e.target.value})}
                      className={cn(campoSelect, "h-10 w-full max-w-none")}
                    >
                      <option value="">Selecione...</option>
                      <option value="A+">A+</option>
                      <option value="A-">A-</option>
                      <option value="B+">B+</option>
                      <option value="B-">B-</option>
                      <option value="AB+">AB+</option>
                      <option value="AB-">AB-</option>
                      <option value="O+">O+</option>
                      <option value="O-">O-</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className={ROTULO}>Contato</Label>
                    <Input value={editingRecord.contato} onChange={e => setEditingRecord({...editingRecord, contato: e.target.value})} className="h-10 bg-card" />
                  </div>
                  <div className="space-y-1.5">
                    <Label className={ROTULO}>Data de nascimento</Label>
                    <div className="flex items-center gap-2">
                      <Input type="date" value={editingRecord.data_nascimento} onChange={e => setEditingRecord({...editingRecord, data_nascimento: e.target.value})} className="h-10 bg-card" />
                      {editingRecord.data_nascimento && (
                        <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
                          {differenceInYears(new Date(), parseISO(editingRecord.data_nascimento))} anos
                        </span>
                      )}
                    </div>
                  </div>
              </div>

              {/* Checklist */}
              <div className="space-y-3">
                {CHECKLIST_ITEMS.map((item) => {
                  const data = editingRecord.checklist_data[item.id] || { sim: false, entries: [{ motivo: "" }] }
                  if (!data.entries) {
                    data.entries = [{ motivo: data.motivo || "" }]
                  }

                  return (
                    <div key={item.id} className="rounded-lg border p-3 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-foreground">{item.label}</span>
                        <SimNao
                          rotulo={item.label}
                          sim={!!data.sim}
                          onChange={v => {
                            const newChecklist = { ...editingRecord.checklist_data }
                            newChecklist[item.id] = { ...data, sim: v }
                            setEditingRecord({ ...editingRecord, checklist_data: newChecklist })
                          }}
                        />
                      </div>

                      <div className="space-y-2">
                        {data.entries.map((entry: any, entryIdx: number) => (
                          <div key={entryIdx} className="flex items-center gap-2">
                            <Input
                              aria-label={`Motivo ou descrição: ${item.label}`}
                              placeholder="Motivo / descrição"
                              value={entry.motivo || ""}
                              onChange={e => {
                                const newChecklist = { ...editingRecord.checklist_data }
                                const newEntries = [...data.entries]
                                newEntries[entryIdx] = { ...entry, motivo: e.target.value }
                                newChecklist[item.id] = { ...data, entries: newEntries }
                                setEditingRecord({ ...editingRecord, checklist_data: newChecklist })
                              }}
                              className="h-10 bg-card flex-1"
                            />
                            <Button
                              variant="outline"
                              size="icon"
                              aria-label={`Remover detalhe de ${item.label}`}
                              title="Remover detalhe"
                              disabled={data.entries.length <= 1}
                              onClick={() => {
                                const newChecklist = { ...editingRecord.checklist_data }
                                const newEntries = [...data.entries]
                                newEntries.splice(entryIdx, 1)
                                newChecklist[item.id] = { ...data, entries: newEntries }
                                setEditingRecord({ ...editingRecord, checklist_data: newChecklist })
                              }}
                              className="size-10 text-destructive"
                            >
                              <Trash2 aria-hidden />
                            </Button>
                          </div>
                        ))}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            const newChecklist = { ...editingRecord.checklist_data }
                            const newEntries = [...data.entries, { motivo: "" }]
                            newChecklist[item.id] = { ...data, entries: newEntries }
                            setEditingRecord({ ...editingRecord, checklist_data: newChecklist })
                          }}
                          className="text-muted-foreground"
                        >
                          <Plus aria-hidden /> Adicionar detalhe
                        </Button>
                      </div>
                    </div>
                  )
                })}

                <div className="rounded-lg border p-3 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
                      <AlertTriangle aria-hidden className={cn("h-4 w-4", editingRecord.checklist_data.faz_uso_anticoagulantes ? "text-destructive" : "text-muted-foreground")} />
                      Faz uso de anticoagulantes?
                    </span>
                    <SimNao
                      rotulo="Uso de anticoagulantes"
                      sim={!!editingRecord.checklist_data.faz_uso_anticoagulantes}
                      onChange={v => setEditingRecord({...editingRecord, checklist_data: {...editingRecord.checklist_data, faz_uso_anticoagulantes: v}})}
                    />
                  </div>
                  {editingRecord.checklist_data.faz_uso_anticoagulantes && (
                    <div className="space-y-1.5">
                      <Label className={ROTULO}>Descrição do uso</Label>
                      <Input
                        placeholder="Medicamento e dosagem"
                        value={editingRecord.checklist_data.faz_uso_anticoagulantes_desc || ""}
                        onChange={e => setEditingRecord({...editingRecord, checklist_data: {...editingRecord.checklist_data, faz_uso_anticoagulantes_desc: e.target.value.toUpperCase()}})}
                        className="h-10 bg-card"
                      />
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className={ROTULO}>Observações adicionais</Label>
                <textarea
                  value={editingRecord.obs}
                  onChange={e => setEditingRecord({...editingRecord, obs: e.target.value})}
                  className={cn("w-full h-24 rounded-md border border-input bg-card p-3 text-sm resize-y", FOCO)}
                />
              </div>
            </div>
          )}

          <DialogFooter>
            <Button onClick={() => setEditingRecord(null)} variant="outline">Cancelar</Button>
            <BotaoOcupado onClick={handleUpdate} ocupado={isUpdating}>Salvar alterações</BotaoOcupado>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
