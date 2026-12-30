"use client"

import { useState, useCallback, useRef, useEffect } from "react"
import { Search, User, Check, Loader2 } from "lucide-react"
import { Input } from "@/components/ui/input"
import { searchMasterPatients, type MasterPatient } from "@/lib/patient-search"
import { format } from "date-fns"
import { cn } from "@/lib/utils"
import { ICONES, Selo } from "@/components/pagina"

interface PatientSearchInputProps {
  onSelect: (patient: MasterPatient) => void
  placeholder?: string
  className?: string
  /** Texto de rótulo acima do input */
  label?: string
  /** Legado: continua aceito, mas não colore mais o bloco */
  color?: "amber" | "blue" | "emerald" | "purple"
}

export function PatientSearchInput({
  onSelect,
  placeholder = "Buscar por nome, CPF ou Cartão SUS...",
  className,
  label = "Importar da Base de Pacientes",
}: PatientSearchInputProps) {
  const [term, setTerm] = useState("")
  const [results, setResults] = useState<MasterPatient[]>([])
  const [isSearching, setIsSearching] = useState(false)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const handleSearch = useCallback((value: string) => {
    setTerm(value)
    if (debounceRef.current) clearTimeout(debounceRef.current)
    if (value.trim().length < 2) {
      setResults([])
      return
    }
    debounceRef.current = setTimeout(async () => {
      setIsSearching(true)
      const res = await searchMasterPatients(value)
      setResults(res)
      setIsSearching(false)
    }, 350)
  }, [])

  const handleSelect = (patient: MasterPatient) => {
    onSelect(patient)
    setTerm("")
    setResults([])
  }

  useEffect(() => () => { if (debounceRef.current) clearTimeout(debounceRef.current) }, [])

  return (
    <div className={cn("p-4 rounded-2xl border bg-card shadow-xs space-y-3", className)}>
      <div className="flex items-center gap-3">
        <Selo icon={ICONES.buscar} />
        <div>
          <h3 className="text-base font-semibold text-foreground">
            {label}
          </h3>
          <p className="text-xs text-muted-foreground">
            {results.length > 0
              ? `${results.length} paciente(s) encontrado(s) — clique para importar`
              : "Digite ao menos 2 caracteres para buscar"}
          </p>
        </div>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder={placeholder}
          value={term}
          onChange={(e) => handleSearch(e.target.value)}
          aria-label={label}
          className="pl-10 pr-10 h-10 rounded-lg bg-card text-sm"
        />
        {isSearching && (
          <div className="absolute right-3 top-1/2 -translate-y-1/2">
            <Loader2 aria-label="Buscando" className="h-4 w-4 animate-spin text-muted-foreground" />
          </div>
        )}
      </div>

      {results.length > 0 && (
        <div className="animate-in slide-in-from-top-2 grid gap-2 sm:grid-cols-2 pt-1 max-h-72 overflow-y-auto">
          {results.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => handleSelect(p)}
              className="w-full min-w-0 flex flex-col gap-3 p-3 bg-card rounded-xl border hover:bg-muted transition-colors text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="h-10 w-10 shrink-0 rounded-lg bg-muted text-secondary-foreground flex items-center justify-center font-semibold">
                  {p.full_name.charAt(0)}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground leading-tight">{p.full_name}</p>
                  <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-2 flex-wrap">
                    {p.cpf && <span>CPF: {p.cpf}</span>}
                    {p.cpf && p.sus && <span className="w-1 h-1 rounded-full bg-border" />}
                    {p.sus && <span>SUS: {p.sus}</span>}
                    {p.data_nascimento && (
                      <>
                        <span className="w-1 h-1 rounded-full bg-border" />
                        <span>DN: {p.data_nascimento}</span>
                      </>
                    )}
                    <span className="w-1 h-1 rounded-full bg-border" />
                    <span className="capitalize">{p.origem_cadastro}</span>
                  </p>
                </div>
              </div>
              <span className="mt-auto h-8 w-full justify-center rounded-md border border-input text-xs font-medium text-foreground inline-flex items-center gap-1.5">
                Importar <Check aria-hidden className="h-3 w-3" />
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
