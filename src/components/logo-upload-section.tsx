"use client"

import type React from "react"

import { useState, useRef } from "react"
import { useAuth } from "@/lib/auth-context"
import { Secao } from "@/components/central-dashboards/ui"
import { ICONES } from "@/components/pagina"
import { Button } from "@/components/ui/button"
import { ImageIcon, Upload, Loader2 } from "lucide-react"

import { avisar, confirmar } from "@/lib/feedback"
interface LogoUploadItemProps {
  title: string
  logoKey: "logo_hto" | "logo_maranhao" | "logo_instituto" | "logo_sus"
  currentValue: string | null
  onUpload: (key: "logo_hto" | "logo_maranhao" | "logo_instituto" | "logo_sus", base64: string | null) => Promise<void>
}

function LogoUploadItem({ title, logoKey, currentValue, onUpload }: LogoUploadItemProps) {
  const [isUploading, setIsUploading] = useState(false)
  const [isRemoving, setIsRemoving] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    // Validar tipo de arquivo
    if (!file.type.startsWith("image/")) {
      avisar("Por favor, selecione um arquivo de imagem válido.")
      return
    }

    // Validar tamanho (máx 2MB)
    if (file.size > 2 * 1024 * 1024) {
      avisar("A imagem deve ter no máximo 2MB.")
      return
    }

    setIsUploading(true)

    try {
      const reader = new FileReader()
      reader.onload = async (event) => {
        const base64 = event.target?.result as string
        await onUpload(logoKey, base64)
        setIsUploading(false)
      }
      reader.onerror = () => {
        avisar("Erro ao ler o arquivo.")
        setIsUploading(false)
      }
      reader.readAsDataURL(file)
    } catch {
      avisar("Erro ao fazer upload da imagem.")
      setIsUploading(false)
    }

    // Limpar input para permitir selecionar o mesmo arquivo novamente
    if (fileInputRef.current) {
      fileInputRef.current.value = ""
    }
  }

  const handleRemove = async () => {
    if (!(await confirmar(`Remover a ${title}? Ela deixa de sair nas fichas e relatórios.`))) return
    setIsRemoving(true)
    await onUpload(logoKey, null)
    setIsRemoving(false)
  }

  return (
    <div className="flex flex-col gap-3 p-3 rounded-2xl border min-w-0">
      {/* Preview da logo */}
      <div className="w-full h-24 rounded-xl bg-white border flex items-center justify-center overflow-hidden shrink-0">
        {currentValue ? (
          <img src={currentValue || "/placeholder.svg"} alt={title} className="w-full h-full object-contain p-2" />
        ) : (
          <ImageIcon className="w-8 h-8 text-muted-foreground" />
        )}
      </div>

      {/* Info e ações */}
      <div className="min-w-0">
        <h4 className="text-sm font-semibold text-foreground">{title}</h4>
        <p className="text-sm text-muted-foreground">
          {currentValue ? (
            <span className="flex items-center gap-1 text-emerald-700">
              <ICONES.concluido aria-hidden className="w-4 h-4" /> Logo configurada
            </span>
          ) : (
            "Nenhuma logo configurada"
          )}
        </p>
      </div>

      {/* Botões */}
      <div className="mt-auto flex items-center gap-2">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
          id={`logo-upload-${logoKey}`}
        />
        <Button
          variant="outline"
          size="sm"
          onClick={() => fileInputRef.current?.click()}
          disabled={isUploading}
          className="flex-1 gap-2"
        >
          {isUploading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Enviando...
            </>
          ) : (
            <>
              <Upload className="w-4 h-4" />
              {currentValue ? "Alterar" : "Enviar"}
            </>
          )}
        </Button>
        {currentValue && (
          <Button
            variant="outline"
            size="icon"
            aria-label={`Remover ${title}`}
            title={`Remover ${title}`}
            onClick={handleRemove}
            disabled={isRemoving}
            className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
          >
            {isRemoving ? <Loader2 className="w-4 h-4 animate-spin" /> : <ICONES.excluir className="w-4 h-4" />}
          </Button>
        )}
      </div>
    </div>
  )
}

export function LogoUploadSection() {
  const { logos, updateLogo } = useAuth()

  const logoItems: { title: string; key: "logo_hto" | "logo_maranhao" | "logo_instituto" | "logo_sus" }[] = [
    { title: "Logo HTO", key: "logo_hto" },
    { title: "Logo Governo do Maranhão", key: "logo_maranhao" },
    { title: "Logo Instituto (Invisa)", key: "logo_instituto" },
    { title: "Logo SUS", key: "logo_sus" },
  ]

  return (
    <Secao icon={ICONES.documento} titulo="Logos para PDFs" detalhe="Aparecem na Ficha de Internação e no Relatório PDF">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {logoItems.map((item) => (
          <LogoUploadItem
            key={item.key}
            title={item.title}
            logoKey={item.key}
            currentValue={logos[item.key]}
            onUpload={updateLogo}
          />
        ))}
      </div>
      <p className="text-xs text-muted-foreground mt-4">
        Formatos aceitos: PNG, JPG, SVG. Tamanho máximo: 2MB por imagem.
      </p>
    </Secao>
  )
}
