"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { MapPin, Target, X, Check } from "lucide-react"
import { cn } from "@/lib/utils"
import { ICONES } from "@/components/pagina"

interface FilterButtonsProps {
  cities: string[]
  destinations: string[]
  procedencias: string[]
  months: string[]
  years: string[]
  selectedCity: string | null
  selectedDestination: string | null
  selectedProcedencia: string | null
  selectedMonth: string | null
  selectedYear: string | null
  onCityChange: (city: string | null) => void
  onDestinationChange: (destination: string | null) => void
  onProcedenciaChange: (procedencia: string | null) => void
  onMonthChange: (month: string | null) => void
  onYearChange: (year: string | null) => void
}

export function FilterButtons({
  cities,
  destinations,
  procedencias,
  months,
  years,
  selectedCity,
  selectedDestination,
  selectedProcedencia,
  selectedMonth,
  selectedYear,
  onCityChange,
  onDestinationChange,
  onProcedenciaChange,
  onMonthChange,
  onYearChange,
}: FilterButtonsProps) {
  const [openCity, setOpenCity] = useState(false)
  const [openDestination, setOpenDestination] = useState(false)
  const [openProcedencia, setOpenProcedencia] = useState(false)
  const [openMonth, setOpenMonth] = useState(false)
  const [openYear, setOpenYear] = useState(false)

  const hasFilters = selectedCity || selectedDestination || selectedProcedencia || selectedMonth || selectedYear

  const clearAllFilters = () => {
    onCityChange(null)
    onDestinationChange(null)
    onProcedenciaChange(null)
    onMonthChange(null)
    onYearChange(null)
  }

  return (
    <div className="grid grid-cols-2 gap-2 w-full sm:flex sm:flex-wrap sm:items-center">
      {/* Cidade Filter */}
      <Popover open={openCity} onOpenChange={setOpenCity}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            className={cn(
              "h-9 w-full min-w-0 sm:w-auto sm:max-w-[220px] justify-between gap-2 rounded-full px-4 whitespace-nowrap border",
              selectedCity
                ? "border-primary bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground"
                : "border-transparent bg-muted text-foreground hover:bg-brand-soft hover:text-brand-strong",
            )}
          >
            <div className="flex min-w-0 items-center gap-2">
              <MapPin className="h-4 w-4" />
              <span className="truncate font-medium">{selectedCity || "Cidade"}</span>
            </div>
            {selectedCity && (
              <X
                className="h-3.5 w-3.5 ml-1 opacity-70 hover:opacity-100"
                onClick={(e) => {
                  e.stopPropagation()
                  onCityChange(null)
                }}
              />
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[240px] p-0 rounded-xl border-border shadow-xs" align="start">
          <Command className="rounded-xl">
            <CommandInput placeholder="Buscar cidade..." className="h-11" />
            <CommandList className="max-h-[280px]">
              <CommandEmpty className="py-4 text-sm text-muted-foreground">Nenhuma cidade encontrada.</CommandEmpty>
              <CommandGroup>
                {cities?.map((city) => (
                  <CommandItem
                    key={city}
                    onSelect={() => {
                      onCityChange(city === selectedCity ? null : city)
                      setOpenCity(false)
                    }}
                    className="rounded-lg mx-1 my-0.5"
                  >
                    <Check
                      className={cn("mr-2 h-4 w-4 text-primary", selectedCity === city ? "opacity-100" : "opacity-0")}
                    />
                    {city}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>

      {/* Destino Filter */}
      <Popover open={openDestination} onOpenChange={setOpenDestination}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            className={cn(
              "h-9 w-full min-w-0 sm:w-auto sm:max-w-[220px] justify-between gap-2 rounded-full px-4 whitespace-nowrap border",
              selectedDestination
                ? "border-primary bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground"
                : "border-transparent bg-muted text-foreground hover:bg-brand-soft hover:text-brand-strong",
            )}
          >
            <div className="flex min-w-0 items-center gap-2">
              <Target className="h-4 w-4" />
              <span className="truncate font-medium">{selectedDestination || "Destino"}</span>
            </div>
            {selectedDestination && (
              <X
                className="h-3.5 w-3.5 ml-1 opacity-70 hover:opacity-100"
                onClick={(e) => {
                  e.stopPropagation()
                  onDestinationChange(null)
                }}
              />
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[240px] p-0 rounded-xl border-border shadow-xs" align="start">
          <Command className="rounded-xl">
            <CommandInput placeholder="Buscar destino..." className="h-11" />
            <CommandList className="max-h-[280px]">
              <CommandEmpty className="py-4 text-sm text-muted-foreground">Nenhum destino encontrado.</CommandEmpty>
              <CommandGroup>
                {destinations?.map((dest) => (
                  <CommandItem
                    key={dest}
                    onSelect={() => {
                      onDestinationChange(dest === selectedDestination ? null : dest)
                      setOpenDestination(false)
                    }}
                    className="rounded-lg mx-1 my-0.5"
                  >
                    <Check
                      className={cn(
                        "mr-2 h-4 w-4 text-primary",
                        selectedDestination === dest ? "opacity-100" : "opacity-0",
                      )}
                    />
                    {dest}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>

      {/* Procedência Filter */}
      <Popover open={openProcedencia} onOpenChange={setOpenProcedencia}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            className={cn(
              "h-9 w-full min-w-0 sm:w-auto sm:max-w-[220px] justify-between gap-2 rounded-full px-4 whitespace-nowrap border",
              selectedProcedencia
                ? "border-primary bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground"
                : "border-transparent bg-muted text-foreground hover:bg-brand-soft hover:text-brand-strong",
            )}
          >
            <div className="flex min-w-0 items-center gap-2">
              <ICONES.procedencia className="h-4 w-4" />
              <span className="truncate font-medium">{selectedProcedencia || "Procedência"}</span>
            </div>
            {selectedProcedencia && (
              <X
                className="h-3.5 w-3.5 ml-1 opacity-70 hover:opacity-100"
                onClick={(e) => {
                  e.stopPropagation()
                  onProcedenciaChange(null)
                }}
              />
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[240px] p-0 rounded-xl border-border shadow-xs" align="start">
          <Command className="rounded-xl">
            <CommandInput placeholder="Buscar procedência..." className="h-11" />
            <CommandList className="max-h-[280px]">
              <CommandEmpty className="py-4 text-sm text-muted-foreground">
                Nenhuma procedência encontrada.
              </CommandEmpty>
              <CommandGroup>
                {procedencias?.map((proc) => (
                  <CommandItem
                    key={proc}
                    onSelect={() => {
                      onProcedenciaChange(proc === selectedProcedencia ? null : proc)
                      setOpenProcedencia(false)
                    }}
                    className="rounded-lg mx-1 my-0.5"
                  >
                    <Check
                      className={cn(
                        "mr-2 h-4 w-4 text-primary",
                        selectedProcedencia === proc ? "opacity-100" : "opacity-0",
                      )}
                    />
                    {proc}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>

      {/* Mês Filter */}
      <Popover open={openMonth} onOpenChange={setOpenMonth}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            className={cn(
              "h-9 w-full min-w-0 sm:w-auto sm:max-w-[220px] justify-between gap-2 rounded-full px-4 whitespace-nowrap border",
              selectedMonth
                ? "border-primary bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground"
                : "border-transparent bg-muted text-foreground hover:bg-brand-soft hover:text-brand-strong",
            )}
          >
            <div className="flex min-w-0 items-center gap-2">
              <ICONES.data className="h-4 w-4" />
              <span className="truncate font-medium">{selectedMonth || "Mês"}</span>
            </div>
            {selectedMonth && (
              <X
                className="h-3.5 w-3.5 ml-1 opacity-70 hover:opacity-100"
                onClick={(e) => {
                  e.stopPropagation()
                  onMonthChange(null)
                }}
              />
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[180px] p-0 rounded-xl border-border shadow-xs" align="start">
          <Command className="rounded-xl">
            <CommandList className="max-h-[320px]">
              <CommandGroup>
                {months?.map((month) => (
                  <CommandItem
                    key={month}
                    onSelect={() => {
                      onMonthChange(month === selectedMonth ? null : month)
                      setOpenMonth(false)
                    }}
                    className="rounded-lg mx-1 my-0.5"
                  >
                    <Check
                      className={cn("mr-2 h-4 w-4 text-primary", selectedMonth === month ? "opacity-100" : "opacity-0")}
                    />
                    {month}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>

      {/* Ano Filter */}
      <Popover open={openYear} onOpenChange={setOpenYear}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            className={cn(
              "h-9 w-full min-w-0 sm:w-auto sm:max-w-[220px] justify-between gap-2 rounded-full px-4 whitespace-nowrap border",
              selectedYear
                ? "border-primary bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground"
                : "border-transparent bg-muted text-foreground hover:bg-brand-soft hover:text-brand-strong",
            )}
          >
            <div className="flex min-w-0 items-center gap-2">
              <ICONES.agenda className="h-4 w-4" />
              <span className="truncate font-medium">{selectedYear || "Ano"}</span>
            </div>
            {selectedYear && (
              <X
                className="h-3.5 w-3.5 ml-1 opacity-70 hover:opacity-100"
                onClick={(e) => {
                  e.stopPropagation()
                  onYearChange(null)
                }}
              />
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[120px] p-0 rounded-xl border-border shadow-xs" align="start">
          <Command className="rounded-xl">
            <CommandList>
              <CommandGroup>
                {years?.map((year) => (
                  <CommandItem
                    key={year}
                    onSelect={() => {
                      onYearChange(year === selectedYear ? null : year)
                      setOpenYear(false)
                    }}
                    className="rounded-lg mx-1 my-0.5"
                  >
                    <Check
                      className={cn("mr-2 h-4 w-4 text-primary", selectedYear === year ? "opacity-100" : "opacity-0")}
                    />
                    {year}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>

      {/* Clear Filters */}
      {hasFilters && (
        <Button
          variant="ghost"
          size="sm"
          onClick={clearAllFilters}
          className="text-brand-strong hover:text-brand-strong hover:bg-brand-soft rounded-full h-9 px-4 w-auto justify-start font-medium whitespace-nowrap"
        >
          <X className="h-4 w-4 mr-2" />
          Limpar filtros
        </Button>
      )}
    </div>
  )
}
