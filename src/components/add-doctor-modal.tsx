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

export function AddDoctorModal({ onSalvo }: { onSalvo?: (nome: string) => void }) {
  const [isOpen, setIsOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const { addDoctor } = useAuth()
  const [error, setError] = useState("")

  const [formData, setFormData] = useState({
    name: "",
    crm: "",
    specialty: "ORTOPEDIA",
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    setError("")

    try {
      await addDoctor({
        name: formData.name,
        specialty: formData.specialty,
      })

      // Aviso neutro: addDoctor não informa se o banco recusou
      avisar(`${formData.name} foi adicionado(a) à lista.`, "info")
      onSalvo?.(formData.name)
      setIsOpen(false)
      setFormData({ name: "", crm: "", specialty: "ORTOPEDIA" })
    } catch (error) {
      console.error("Erro ao cadastrar médico:", error)
      setError("Não foi possível cadastrar. Tente novamente.")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="h-9 gap-2 bg-card border-input">
          <ICONES.novo className="h-4 w-4" />
          Novo Médico
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl bg-card rounded-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3 text-base">
            <Selo icon={ICONES.medico} />
            Cadastrar Novo Médico
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="grid sm:grid-cols-2 gap-4 pt-4">
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="name">Nome Completo *</Label>
            <Input
              id="name"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value.toUpperCase() })}
              required
              placeholder="DR. NOME DO MÉDICO"
              className="h-10 uppercase border-input"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="crm">CRM</Label>
            <Input
              id="crm"
              value={formData.crm}
              onChange={(e) => setFormData({ ...formData, crm: e.target.value })}
              placeholder="0000-MA"
              className="h-10 border-input"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="specialty">Especialidade</Label>
            <Input
              id="specialty"
              value={formData.specialty}
              onChange={(e) => setFormData({ ...formData, specialty: e.target.value.toUpperCase() })}
              placeholder="ORTOPEDIA"
              className="h-10 uppercase border-input"
            />
          </div>
          {error && <p role="alert" className="sm:col-span-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
          <DialogFooter className="gap-2 sm:col-span-2 border-t pt-4">
            <Button type="button" variant="outline" onClick={() => setIsOpen(false)} disabled={isSubmitting}>
              Cancelar
            </Button>
            <BotaoOcupado type="submit" ocupado={isSubmitting} textoOcupado="Cadastrando...">
              Cadastrar Médico
            </BotaoOcupado>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
