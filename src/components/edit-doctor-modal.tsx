"use client"

import type React from "react"
import { useState, useEffect } from "react"
import { useAuth, type Doctor } from "@/lib/auth-context"
import { ICONES, Selo } from "@/components/pagina"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { BotaoOcupado } from "@/components/listagem"
import { avisar } from "@/lib/feedback"

interface EditDoctorModalProps {
  doctor: Doctor
  onSalvo?: (nome: string) => void
}

export function EditDoctorModal({ doctor, onSalvo }: EditDoctorModalProps) {
  const { updateDoctor } = useAuth()
  const [open, setOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState("")
  const [formData, setFormData] = useState({
    name: doctor.name,
    specialty: doctor.specialty,
  })

  useEffect(() => {
    if (open) {
      setFormData({
        name: doctor.name,
        specialty: doctor.specialty,
      })
      setError("")
    }
  }, [open, doctor])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formData.name.trim() || !formData.specialty.trim()) return

    setIsSubmitting(true)
    setError("")
    try {
      await updateDoctor({
        id: doctor.id,
        name: formData.name.trim().toUpperCase(),
        specialty: formData.specialty.trim().toUpperCase(),
      })
      // Aviso neutro: updateDoctor não informa se o banco recusou
      const nome = formData.name.trim().toUpperCase()
      avisar(`Alterações de ${nome} aplicadas à lista.`, "info")
      onSalvo?.(nome)
      setOpen(false)
    } catch (err) {
      console.error(err)
      setError("Não foi possível salvar. Tente novamente.")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={`Editar ${doctor.name}`} title={`Editar ${doctor.name}`} className="h-11 w-11 sm:h-9 sm:w-9 text-secondary-foreground">
          <ICONES.editar className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl bg-card rounded-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3 text-base">
            <Selo icon={ICONES.editar} />
            Editar Médico
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="grid sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="edit-doctor-name">Nome do Médico</Label>
            <Input
              id="edit-doctor-name"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              placeholder="Dr. João Silva"
              className="h-10 uppercase border-input"
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit-doctor-specialty">Especialidade</Label>
            <Input
              id="edit-doctor-specialty"
              value={formData.specialty}
              onChange={(e) => setFormData({ ...formData, specialty: e.target.value })}
              placeholder="Ortopedia"
              className="h-10 uppercase border-input"
              required
            />
          </div>

          {error && <p role="alert" className="sm:col-span-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}

          <div className="sm:col-span-2 flex flex-wrap justify-end gap-3 border-t pt-4">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={isSubmitting}>
              Cancelar
            </Button>
            <BotaoOcupado type="submit" ocupado={isSubmitting}>
              Salvar Alterações
            </BotaoOcupado>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
