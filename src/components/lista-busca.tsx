"use client"

import { useState } from "react"
import { Check, ChevronsUpDown, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

// Lista suspensa com busca (mesmo padrão do cadastro de internação).
export function ListaBusca({
  valor, opcoes, onChange, placeholder = "Selecione...", buscaPlaceholder = "Buscar...",
  vazio = "Nenhum resultado.", carregando = false, desabilitado = false, className, largura = 320,
}: {
  valor: string
  opcoes: string[]
  onChange: (v: string) => void
  placeholder?: string
  buscaPlaceholder?: string
  vazio?: string
  carregando?: boolean
  desabilitado?: boolean
  className?: string
  largura?: number
}) {
  const [aberto, setAberto] = useState(false)
  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={aberto}
          disabled={desabilitado}
          className={cn("w-full justify-between font-semibold rounded-xl bg-white/70 px-3", !valor && "text-muted-foreground font-normal", className)}
        >
          <span className="truncate">{valor || placeholder}</span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="p-0 rounded-2xl shadow-premium z-[300]" style={{ width: largura }} align="start">
        <Command className="rounded-2xl">
          <CommandInput placeholder={buscaPlaceholder} className="h-11" />
          <CommandList>
            {carregando ? (
              <div className="p-4 flex items-center justify-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Carregando...
              </div>
            ) : (
              <>
                <CommandEmpty>{vazio}</CommandEmpty>
                <CommandGroup className="max-h-[280px] overflow-y-auto">
                  {opcoes.map((op) => (
                    <CommandItem
                      key={op}
                      value={op}
                      onSelect={() => { onChange(op); setAberto(false) }}
                      className="rounded-lg"
                    >
                      <Check className={cn("mr-2 h-4 w-4", valor === op ? "opacity-100" : "opacity-0")} />
                      {op}
                    </CommandItem>
                  ))}
                </CommandGroup>
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
