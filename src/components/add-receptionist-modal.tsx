"use client"

import type React from "react"
import { useState } from "react"
import { useAuth } from "@/lib/auth-context"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { BotaoOcupado } from "@/components/listagem"
import { avisar } from "@/lib/feedback"
import { ICONES, Selo } from "@/components/pagina"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "@/components/ui/dialog"
import { Checkbox } from "@/components/ui/checkbox"

export function AddReceptionistModal({ onSalvo }: { onSalvo?: (nome: string) => void }) {
  const [isOpen, setIsOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const { addReceptionist, receptionists } = useAuth()

  const [formData, setFormData] = useState({
    name: "",
    username: "",
    password: "@htocaxias",
    allowedModules: [] as string[],
    allowedSubmodules: [] as string[],
  })
  const [error, setError] = useState("")

  const handleNameChange = (name: string) => {
    const username = name
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\s+/g, "")
      .replace(/[^a-z]/g, "")
    setFormData((prev) => ({ ...prev, name, username }))
    setError("")
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    // Verificar se username já existe
    const existingUsernames = receptionists.map((r) => r.username.toLowerCase())
    if (existingUsernames.includes(formData.username.toLowerCase())) {
      setError("Este usuário já existe!")
      return
    }

    setIsSubmitting(true)

    try {
      await addReceptionist({
        name: formData.name.toUpperCase(),
        username: formData.username,
        password: formData.password,
        allowedModules: formData.allowedModules,
        allowedSubmodules: formData.allowedSubmodules,
      } as any)

      // Aviso neutro: addReceptionist não informa se o banco recusou
      avisar(`${formData.name.toUpperCase()} foi cadastrada.`, "sucesso")
      onSalvo?.(formData.name.toUpperCase())
      setIsOpen(false)
      setFormData({
        name: "",
        username: "",
        password: "@htocaxias",
        allowedModules: [],
        allowedSubmodules: [],
      })
      setError("")
    } catch (error) {
      console.error("Erro ao cadastrar recepcionista:", error)
      setError(error instanceof Error ? error.message : "Erro ao cadastrar. Tente novamente.")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="h-9 gap-2 bg-card border-input">
          <ICONES.novo className="h-4 w-4" />
          Nova Recepcionista
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl bg-card rounded-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3 text-base">
            <Selo icon={ICONES.recepcionista} />
            Cadastrar Nova Recepcionista
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-6 pt-4">
          <div className="grid sm:grid-cols-2 gap-4 items-start">
            <div className="space-y-2">
              <Label htmlFor="name">Nome Completo *</Label>
              <Input
                id="name"
                value={formData.name}
                onChange={(e) => handleNameChange(e.target.value)}
                required
                placeholder="Ex: Maria Silva"
                className="h-10 border-input"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="username">Usuário (gerado automaticamente)</Label>
              <Input
                id="username"
                value={formData.username}
                onChange={(e) => {
                  setFormData((prev) => ({ ...prev, username: e.target.value }))
                  setError("")
                }}
                required
                placeholder="Usuário será gerado do nome"
                className="h-10 border-input bg-muted"
              />
            </div>
          </div>

          <div className="space-y-4 pt-4 border-t">
            <p className="text-sm font-semibold text-foreground">Permissões de acesso</p>

            <div className="grid sm:grid-cols-2 gap-3 items-start">
              <div className="flex items-start space-x-3 p-3 rounded-lg border hover:bg-muted transition-colors duration-150">
                <Checkbox
                  id="module-internacoes"
                  checked={formData.allowedModules.includes("INTERNACOES")}
                  onCheckedChange={(checked) => {
                    setFormData(prev => ({
                      ...prev,
                      allowedModules: checked
                        ? [...prev.allowedModules, "INTERNACOES"]
                        : prev.allowedModules.filter(m => m !== "INTERNACOES")
                    }))
                  }}
                />
                <Label htmlFor="module-internacoes" className="grid gap-1.5 leading-none cursor-pointer">
                  <span className="font-semibold flex items-center gap-2">
                    <ICONES.internacoes className="h-4 w-4 text-muted-foreground" />
                    Internações
                  </span>
                  <span className="text-xs text-muted-foreground">Fluxo de pacientes e dashboard.</span>
                </Label>
              </div>

              <div className="flex items-start space-x-3 p-3 rounded-lg border hover:bg-muted transition-colors duration-150">
                <Checkbox
                  id="module-triagem"
                  checked={formData.allowedModules.includes("TRIAGEM")}
                  onCheckedChange={(checked) => {
                    setFormData(prev => ({
                      ...prev,
                      allowedModules: checked
                        ? [...prev.allowedModules, "TRIAGEM"]
                        : prev.allowedModules.filter(m => m !== "TRIAGEM")
                    }))
                  }}
                />
                <Label htmlFor="module-triagem" className="grid gap-1.5 leading-none cursor-pointer">
                  <span className="font-semibold flex items-center gap-2">
                    <ICONES.triagem className="h-4 w-4 text-muted-foreground" />
                    Triagem
                  </span>
                  <span className="text-xs text-muted-foreground">Módulo de classificação de risco.</span>
                </Label>
              </div>

              <div className="space-y-3 sm:col-span-2">
                <div className="flex items-start space-x-3 p-3 rounded-lg border hover:bg-muted transition-colors duration-150">
                  <Checkbox
                    id="module-recepcao"
                    checked={formData.allowedModules.includes("RECEPCAO")}
                    onCheckedChange={(checked) => {
                      setFormData(prev => ({
                        ...prev,
                        allowedModules: checked
                          ? [...prev.allowedModules, "RECEPCAO"]
                          : prev.allowedModules.filter(m => m !== "RECEPCAO")
                      }))
                    }}
                  />
                  <Label htmlFor="module-recepcao" className="grid gap-1.5 leading-none cursor-pointer">
                    <span className="font-semibold flex items-center gap-2">
                      <ICONES.chamar className="h-4 w-4 text-muted-foreground" />
                      Recepção
                    </span>
                    <span className="text-xs text-muted-foreground">Submódulos de atendimento.</span>
                  </Label>
                </div>

                {formData.allowedModules.includes("RECEPCAO") && (
                  <div className="ml-4 sm:ml-8 grid grid-cols-1 gap-2 border-l-2 pl-4 py-1 animate-in fade-in duration-150">
                    {["EXAMES", "RETORNO", "CONSULTA", "VAGAS_CONSULTA","VAGAS_RETORNO"].map(sub => (
                      <div key={sub} className="flex items-center space-x-3 p-2 rounded-lg hover:bg-muted transition-colors duration-150">
                        <Checkbox
                          id={`sub-${sub}`}
                          checked={formData.allowedSubmodules.includes(sub)}
                          onCheckedChange={(checked) => {
                            setFormData(prev => ({
                              ...prev,
                              allowedSubmodules: checked
                                ? [...prev.allowedSubmodules, sub]
                                : prev.allowedSubmodules.filter(s => s !== sub)
                            }))
                          }}
                        />
                        <Label htmlFor={`sub-${sub}`} className="text-sm font-medium cursor-pointer">{sub === "VAGAS_CONSULTA" ? "Vagas de consulta (definir vagas dos médicos)" : sub === "VAGAS_RETORNO" ? "Vagas de retorno (definir vagas dos médicos)" : sub.charAt(0) + sub.slice(1).toLowerCase()}</Label>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t">
            <Label htmlFor="password">Senha de Acesso</Label>
            <Input
              id="password"
              value={formData.password}
              onChange={(e) => setFormData((prev) => ({ ...prev, password: e.target.value }))}
              required
            />
            <p className="text-xs text-muted-foreground">Senha padrão: @htocaxias</p>
          </div>

          {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
          <DialogFooter className="gap-2 pt-4">
            <Button type="button" variant="outline" onClick={() => setIsOpen(false)} disabled={isSubmitting}>
              Cancelar
            </Button>
            <BotaoOcupado type="submit" ocupado={isSubmitting} textoOcupado="Cadastrando...">
              Cadastrar Recepcionista
            </BotaoOcupado>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
