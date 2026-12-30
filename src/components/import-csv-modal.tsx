"use client"

import type React from "react"
import { useState, useRef } from "react"
import { useAuth } from "@/lib/auth-context"
import type { Patient } from "@/lib/data"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Upload, AlertCircle, AlertTriangle, Info } from "lucide-react"
import { calculateAge, cn } from "@/lib/utils"
import { Listagem } from "@/components/listagem"
import { confirmar } from "@/lib/feedback"
import { Etapas, Selo, ICONES } from "@/components/pagina"

export function ImportCSVModal() {
  const [open, setOpen] = useState(false)
  const [isImporting, setIsImporting] = useState(false)
  const [importResult, setImportResult] = useState<{ success: boolean; message: string; count: number } | null>(null)
  const [previewData, setPreviewData] = useState<Patient[] | null>(null)
  const [arrastando, setArrastando] = useState(false)
  const [erroArquivo, setErroArquivo] = useState("")
  const fileInputRef = useRef<HTMLInputElement>(null)
  const { importPatientsFromCSV } = useAuth()

  // Ordem das colunas na exportação:
  // 0: Ordem, 1: Data, 2: Paciente, 3: CPF, 4: Cidade Origem, 5: Horário,
  // 6: Leito, 7: SUS, 8: Data Nascimento, 9: Idade, 10: Procedência,
    // 11: Destino, 12: Prontuário, 13: Médico, 14: Procedimento, 15: Recepcionista, 16: Estado, 17: Telefone
    const parseCSV = (content: string): Patient[] => {
      const lines = content.split("\n").filter((line) => line.trim())
      if (lines.length < 2) return []
  
      const patients: Patient[] = []
  
      for (let i = 1; i < lines.length; i++) {
        const values = lines[i].split(";").map((v) => v.trim().replace(/"/g, ""))
        if (values.length >= 18) {
          const procedencia = values[10] || ""
          const dataNascimento = values[8] || ""
          const idade = dataNascimento ? calculateAge(dataNascimento) : values[9] || ""
  
          patients.push({
            id: i,
            ordem: Number.parseInt(values[0]) || i,
            data: values[1] || "",
            paciente: values[2] || "",
            cpf: values[3] || "",
            cidadeOrigem: values[4] || "",
            horario: values[5] || "",
            leito: values[6] || "",
            sus: values[7] || "",
            dataNascimento: dataNascimento,
            idade: idade,
            procedencia: procedencia,
            isResidencia: procedencia.toUpperCase() === "RESIDÊNCIA" || procedencia.toUpperCase() === "RESIDENCIA",
            destino: values[11] || "",
            prontuario: values[12] || "",
            medico: values[13] || "",
            procedimento: values[14] || "",
            recepcionista: values[15] || "",
            estado: values[16] || "MA",
            telefone: values[17] || "",
          })
        }
      }


    return patients
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => lerArquivo(e.target.files?.[0])

  const lerArquivo = (file?: File) => {
    if (!file || isImporting) return
    setImportResult(null)
    setPreviewData(null)
    if (!file.name.toLowerCase().endsWith(".csv")) return setErroArquivo("Selecione um arquivo .csv.")
    setErroArquivo("")

    const reader = new FileReader()
    reader.onload = (event) => {
      const content = event.target?.result as string
      const parsedPatients = parseCSV(content)
      setPreviewData(parsedPatients)
      if (!parsedPatients.length) setErroArquivo("Nenhum registro válido no arquivo. Confira se ele tem as 18 colunas separadas por ponto e vírgula.")
    }
    reader.readAsText(file, "UTF-8")
  }

  const handleImport = async () => {
    if (!previewData || previewData.length === 0) return
    const ok = await confirmar({
      perigo: true,
      titulo: "Substituir todos os pacientes?",
      mensagem: `Todos os registros atuais serão apagados e substituídos por ${previewData.length} ${previewData.length === 1 ? "registro" : "registros"} do arquivo. Esta ação não pode ser desfeita.`,
      confirmarTexto: "Substituir dados",
    })
    if (!ok) return

    setIsImporting(true)

    try {
      await importPatientsFromCSV(previewData)
      setImportResult({
        success: true,
        message: "Importação concluída. Os pacientes foram substituídos pelos do arquivo.",
        count: previewData.length,
      })
      setPreviewData(null)

      if (fileInputRef.current) {
        fileInputRef.current.value = ""
      }
    } catch (error) {
      console.log("[v0] Error importing CSV:", error)
      setImportResult({
        success: false,
        message: error instanceof Error ? error.message : "Erro ao importar dados.",
        count: 0,
      })
    } finally {
      setIsImporting(false)
    }
  }

  const handleClose = () => {
    setOpen(false)
    setPreviewData(null)
    setImportResult(null)
    setErroArquivo("")
    if (fileInputRef.current) {
      fileInputRef.current.value = ""
    }
  }

  const incompletos = previewData?.filter((p) => !p.paciente || !p.cpf).length ?? 0

  return (
    <Dialog open={open} onOpenChange={(v) => { if (isImporting) return; if (v) setOpen(true); else handleClose() }}>
      <DialogTrigger asChild>
        <Button className="gap-2">
          <Upload className="h-4 w-4" />
          Importar CSV
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-3xl max-h-[90dvh] overflow-y-auto" onDragOver={(e) => e.preventDefault()} onDrop={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3 text-base">
            <Selo icon={ICONES.importar} />
            Importar Dados CSV
          </DialogTitle>
          <DialogDescription>
            Selecione um arquivo CSV exportado anteriormente para atualizar o banco de dados
          </DialogDescription>
        </DialogHeader>

        <div className="min-w-0 space-y-4">
          <Etapas atual={importResult?.success ? 3 : previewData?.length ? 1 : 0}
            itens={[{ rotulo: "Arquivo", icon: ICONES.documento }, { rotulo: "Conferir", icon: ICONES.ver }, { rotulo: "Importar", icon: ICONES.importar }]} />
          {/* Upload Area */}
          <div
            onDragOver={(e) => { e.preventDefault(); setArrastando(true) }}
            onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setArrastando(false) }}
            onDrop={(e) => { e.preventDefault(); setArrastando(false); lerArquivo(e.dataTransfer.files?.[0]) }}
            className={cn("border-2 border-dashed rounded-2xl p-5 text-center transition-colors focus-within:ring-2 focus-within:ring-ring", arrastando ? "border-primary bg-brand-soft" : "border-muted-foreground/25 hover:border-primary/50")}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv"
              onChange={handleFileChange}
              className="sr-only"
              id="csv-upload"
            />
            <label htmlFor="csv-upload" className="cursor-pointer">
              <div className="flex flex-col items-center gap-2">
                <div className="p-3 rounded-xl bg-muted">
                  <Upload className="h-8 w-8 text-muted-foreground" />
                </div>
                <div>
                  <p className="font-medium text-foreground">Clique para selecionar o arquivo</p>
                  <p className="text-sm text-muted-foreground">{arrastando ? "Solte para carregar" : "ou arraste e solte aqui"}</p>
                </div>
                <p className="text-xs text-muted-foreground">Apenas arquivos .csv são aceitos</p>
              </div>
            </label>
          </div>

          {erroArquivo && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{erroArquivo}</p>}

          {/* Conferência antes de substituir a base */}
          {previewData && previewData.length > 0 && (
            <div className="space-y-3">
              <div role="alert" className="flex gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-amber-900">
                <AlertTriangle aria-hidden className="h-5 w-5 shrink-0" />
                <p className="text-sm">
                  <b>A importação apaga todos os pacientes atuais</b> e grava os {previewData.length} registros abaixo.
                  {incompletos > 0 && <span className="block">{incompletos} {incompletos === 1 ? "linha está" : "linhas estão"} sem nome ou CPF.</span>}
                </p>
              </div>
              <Listagem<Patient>
                rotulo="Registros do arquivo"
                itens={previewData}
                chave={(p) => String(p.id)}
                nome={(p) => p.paciente || "Sem nome"}
                meta={(p) => p.cpf ? `CPF ${p.cpf}` : <span className="font-medium text-amber-800">Sem CPF</span>}
                colunas={[
                  { id: "data", titulo: "Data", celula: (p) => p.data || "-" },
                  { id: "cidade", titulo: "Cidade", celula: (p) => p.cidadeOrigem || "-" },
                ]}
                porPagina={8}
                alturaMaxima={null}
              />
            </div>
          )}

          {/* Result */}
          {importResult && (
            <div
              role={importResult.success ? "status" : "alert"}
              className={`p-4 rounded-xl border ${
                importResult.success
                  ? "bg-sky-50 border-sky-200"
                  : "bg-destructive/5 border-destructive/30"
              }`}
            >
              <div className="flex items-center gap-3">
                {importResult.success ? (
                  <Info aria-hidden className="h-5 w-5 shrink-0 text-sky-700" />
                ) : (
                  <AlertCircle className="h-5 w-5 text-destructive" />
                )}
                <div>
                  <p className={`font-medium ${importResult.success ? "text-sky-900" : "text-destructive"}`}>
                    {importResult.message}
                  </p>
                  {importResult.success && (
                    <p className="text-sm text-muted-foreground">{importResult.count} registros gravados</p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={handleClose} disabled={isImporting}>
            {importResult?.success ? "Fechar" : "Cancelar"}
          </Button>
          {previewData && previewData.length > 0 && !importResult && (
            <Button
              onClick={handleImport}
              disabled={isImporting}
              className="gap-2"
            >
              {isImporting ? (
                <>
                  <div className="h-4 w-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                  Importando...
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4" />
                  Confirmar Importação
                </>
              )}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
