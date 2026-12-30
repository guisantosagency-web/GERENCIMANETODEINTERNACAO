"use client"

import { useState, useEffect, useMemo } from "react"
import { createBrowserClient } from "@supabase/ssr"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { format } from "date-fns"
import { Calendar, Save, CheckCircle, FileText } from "lucide-react"

import { avisar } from "@/lib/feedback"
export const EXAM_TYPES = [
  "Ultrassom",
  "Ecocardiograma",
  "Tomografia",
  "Tomografia c/ Contraste e Angiotomografia"
]

export function DailyExamsModal({ isOpen, setIsOpen, onSuccess, existingRecord }: any) {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [success, setSuccess] = useState(false)
  const [formData, setFormData] = useState({
    date: format(new Date(), 'yyyy-MM-dd'),
    exame: EXAM_TYPES[0],
    presentes: "",
    faltas: ""
  })

  const supabase = useMemo(
    () => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!),
    [],
  )

  useEffect(() => {
    if (existingRecord) {
      setFormData({
        date: existingRecord.date,
        exame: existingRecord.exame || EXAM_TYPES[0],
        presentes: existingRecord.presentes?.toString() || "",
        faltas: existingRecord.faltas?.toString() || ""
      })
    } else {
      setFormData({
        date: format(new Date(), 'yyyy-MM-dd'),
        exame: EXAM_TYPES[0],
        presentes: "",
        faltas: ""
      })
    }
  }, [existingRecord, isOpen])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    try {
      const payload: any = {
        date: formData.date,
        exame: formData.exame,
        presentes: parseInt(formData.presentes) || 0,
        faltas: parseInt(formData.faltas) || 0,
      }

      // Se for edição, mantemos o ID para atualizar o registro correto
      if (existingRecord && existingRecord.id) {
        payload.id = existingRecord.id
      }

      const { error } = await supabase
        .from("daily_exams")
        .upsert([payload], { onConflict: existingRecord ? "id" : "date,exame" })

      if (error) throw error

      setSuccess(true)
      setTimeout(() => {
        setIsOpen(false)
        onSuccess?.()
        setSuccess(false)
      }, 1000)
    } catch (e) {
      console.error(e)
      avisar("Erro ao salvar! Verifique se já existe um registro deste exame para a data informada.")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogContent className="max-w-md bg-card rounded-xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-semibold">
            <FileText aria-hidden className="h-4 w-4 text-muted-foreground" />
            {existingRecord ? "Editar registro" : "Registrar exame"}
          </DialogTitle>
          <DialogDescription>
            Registre a quantidade de pacientes presentes e faltas para um exame específico nesta data.
          </DialogDescription>
        </DialogHeader>

        {success ? (
          <div role="status" className="flex flex-col items-center justify-center p-8 gap-2">
            <CheckCircle aria-hidden className="h-10 w-10 text-emerald-700" />
            <p className="font-semibold text-base text-foreground">Salvo com sucesso!</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">

            <div className="space-y-1.5">
              <Label htmlFor="data-registro" className="text-sm font-medium text-secondary-foreground">Data do registro</Label>
              <div className="relative">
                <Input
                  id="data-registro"
                  type="date"
                  value={formData.date}
                  onChange={e => setFormData(prev => ({ ...prev, date: e.target.value }))}
                  required
                  max={format(new Date(), 'yyyy-MM-dd')}
                  className="h-10 pl-10 rounded-lg bg-card"
                />
                <Calendar aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="tipo-exame" className="text-sm font-medium text-secondary-foreground">Tipo de exame</Label>
              <select
                id="tipo-exame"
                value={formData.exame}
                onChange={(e) => setFormData(prev => ({ ...prev, exame: e.target.value }))}
                required
                disabled={!!existingRecord}
                className="w-full h-10 bg-card border border-input px-3 rounded-lg text-sm cursor-pointer disabled:opacity-50 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                {EXAM_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="presentes" className="text-sm font-medium text-secondary-foreground">Presentes</Label>
                <Input
                  id="presentes"
                  type="number"
                  min="0"
                  value={formData.presentes}
                  onChange={e => setFormData(prev => ({ ...prev, presentes: e.target.value }))}
                  placeholder="Qtd"
                  className="font-semibold text-lg h-12 text-center rounded-lg tabular-nums"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="faltas" className="text-sm font-medium text-secondary-foreground">Faltas</Label>
                <Input
                  id="faltas"
                  type="number"
                  min="0"
                  value={formData.faltas}
                  onChange={e => setFormData(prev => ({ ...prev, faltas: e.target.value }))}
                  placeholder="Qtd"
                  className="font-semibold text-lg h-12 text-center rounded-lg tabular-nums"
                  required
                />
              </div>
            </div>

            <DialogFooter className="pt-4 border-t">
              <Button type="button" variant="outline" onClick={() => setIsOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={isSubmitting} className="gap-2">
                {isSubmitting ? "Salvando..." : (
                  <>
                    <Save className="h-4 w-4" />
                    Salvar registro
                  </>
                )}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
