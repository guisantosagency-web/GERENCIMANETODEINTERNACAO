"use client"

import type React from "react"
import { useState, useEffect } from "react"
import { useAuth, type Receptionist } from "@/lib/auth-context"
import { ICONES, Selo } from "@/components/pagina"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { BotaoOcupado } from "@/components/listagem"
import { avisar } from "@/lib/feedback"
import { Checkbox } from "@/components/ui/checkbox"

interface EditReceptionistModalProps {
  receptionist: Receptionist
  onSalvo?: (nome: string) => void
}

export function EditReceptionistModal({ receptionist, onSalvo }: EditReceptionistModalProps) {
  const { updateReceptionist } = useAuth()
  const [open, setOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState("")
  const [formData, setFormData] = useState({
    name: receptionist.name,
    username: receptionist.username,
    allowedModules: receptionist.allowedModules || [],
    allowedSubmodules: receptionist.allowedSubmodules || [],
  })

  useEffect(() => {
    if (open) {
      setFormData({
        name: receptionist.name,
        username: receptionist.username,
        allowedModules: receptionist.allowedModules || [],
        allowedSubmodules: receptionist.allowedSubmodules || [],
      })
      setError("")
    }
  }, [open, receptionist])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formData.name.trim() || !formData.username.trim()) return

    setIsSubmitting(true)
    setError("")
    try {
      await updateReceptionist({
        id: receptionist.id,
        name: formData.name.trim().toUpperCase(),
        username: formData.username.trim().toLowerCase(),
        allowedModules: formData.allowedModules,
        allowedSubmodules: formData.allowedSubmodules,
      })
      // Aviso neutro: updateReceptionist não informa se o banco recusou
      const nome = formData.name.trim().toUpperCase()
      avisar(`Alterações de ${nome} salvas.`, "sucesso")
      onSalvo?.(nome)
      setOpen(false)
    } catch (err) {
      console.error(err)
      setError(err instanceof Error ? err.message : "Não foi possível salvar. Tente novamente.")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={`Editar ${receptionist.name}`} title={`Editar ${receptionist.name}`} className="h-11 w-11 sm:h-9 sm:w-9 text-secondary-foreground">
          <ICONES.editar className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl bg-card rounded-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3 text-base">
            <Selo icon={ICONES.editar} />
            Editar Recepcionista
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-6 pt-4">
          <div className="grid sm:grid-cols-2 gap-4 items-start">
            <div className="space-y-2">
              <Label htmlFor="edit-receptionist-name">Nome Completo</Label>
              <Input
                id="edit-receptionist-name"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="Maria Silva"
                className="h-10 uppercase border-input"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-receptionist-username">Usuário de Login</Label>
              <Input
                id="edit-receptionist-username"
                value={formData.username}
                onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                placeholder="maria"
                className="h-10 lowercase border-input bg-muted"
                required
              />
            </div>
          </div>

          <div className="space-y-4 pt-4 border-t">
            <p className="text-sm font-semibold text-foreground">Permissões de acesso</p>

            <div className="grid sm:grid-cols-2 gap-3 items-start">
              <div className="flex items-start space-x-3 p-3 rounded-lg border hover:bg-muted transition-colors duration-150">
                <Checkbox
                  id="edit-module-internacoes"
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
                <Label htmlFor="edit-module-internacoes" className="grid gap-1.5 leading-none cursor-pointer">
                  <span className="font-semibold flex items-center gap-2">
                    <ICONES.internacoes className="h-4 w-4 text-muted-foreground" />
                    Internações
                  </span>
                  <span className="text-xs text-muted-foreground">Fluxo de pacientes e dashboard.</span>
                </Label>
              </div>

              <div className="flex items-start space-x-3 p-3 rounded-lg border hover:bg-muted transition-colors duration-150">
                <Checkbox
                  id="edit-module-triagem"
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
                <Label htmlFor="edit-module-triagem" className="grid gap-1.5 leading-none cursor-pointer">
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
                    id="edit-module-recepcao"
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
                  <Label htmlFor="edit-module-recepcao" className="grid gap-1.5 leading-none cursor-pointer">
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
                          id={`edit-sub-${sub}`}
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
                        <Label htmlFor={`edit-sub-${sub}`} className="text-sm font-medium cursor-pointer">{sub === "VAGAS_CONSULTA" ? "Vagas de consulta (definir vagas dos médicos)" : sub === "VAGAS_RETORNO" ? "Vagas de retorno (definir vagas dos médicos)" : sub.charAt(0) + sub.slice(1).toLowerCase()}</Label>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}

          <DialogFooter className="gap-2 pt-4">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={isSubmitting}>
              Cancelar
            </Button>
            <BotaoOcupado type="submit" ocupado={isSubmitting}>
              Salvar Alterações
            </BotaoOcupado>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
