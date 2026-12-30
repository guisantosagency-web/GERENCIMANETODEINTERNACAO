"use client"

import { useState, useMemo, useEffect } from "react"
import { ehPacienteTeste } from "@/lib/paciente-teste"
import dynamic from "next/dynamic"
import { useAuth } from "@/lib/auth-context"
import { MiniBarras } from "@/components/central-dashboards/ui"
import { FaixaStatus, CartaoIndicador, rolarPara } from "@/components/central-dashboards/painel-internacoes"
import { BarraFerramentas, CabecalhoPagina, ICONES } from "@/components/pagina"
import { paraIsoData } from "@/lib/periodo"
import { FilterButtons } from "@/components/filter-buttons"
import { Activity, MapPin, Baby, Home, ArrowLeft } from "lucide-react"
import Link from "next/link"
import { Button } from "@/components/ui/button"

// Import the new client-only charts component with dynamic to avoid SSR issues
const DashboardCharts = dynamic(() => import("@/components/dashboard-charts").then(m => m.DashboardCharts), {
    ssr: false,
    loading: () => <div role="status" className="h-72 w-full flex items-center justify-center rounded-xl border bg-card text-sm text-muted-foreground">Carregando gráficos...</div>
})

const MONTH_MAP: Record<string, string> = {
    Janeiro: "01", Fevereiro: "02", Março: "03", Abril: "04", Maio: "05", Junho: "06",
    Julho: "07", Agosto: "08", Setembro: "09", Outubro: "10", Novembro: "11", Dezembro: "12",
}

export default function InternacoesDashboard() {
    const { patients } = useAuth()
    const [mounted, setMounted] = useState(false)

    useEffect(() => {
        setMounted(true)
    }, [])

    const [selectedCity, setSelectedCity] = useState<string | null>(null)
    const [selectedDestination, setSelectedDestination] = useState<string | null>(null)
    const [selectedProcedencia, setSelectedProcedencia] = useState<string | null>(null)
    const [selectedMonth, setSelectedMonth] = useState<string | null>(null)
    const [selectedYear, setSelectedYear] = useState<string | null>(null)

    const { cities, destinations, procedencias } = useMemo(() => {
        const c = new Set<string>()
        const d = new Set<string>()
        const p = new Set<string>()
        patients.forEach(pat => {
            if (pat.cidadeOrigem) c.add(pat.cidadeOrigem)
            if (pat.destino) d.add(pat.destino)
            if (pat.procedencia) p.add(pat.procedencia)
        })
        return {
            cities: Array.from(c).sort(),
            destinations: Array.from(d).sort(),
            procedencias: Array.from(p).sort()
        }
    }, [patients])

    const months = Object.keys(MONTH_MAP)
    const years = ["2024", "2025", "2026"]

    const filteredPatients = useMemo(() => {
        return patients.filter((p) => {
            if (ehPacienteTeste(p.paciente, p.cpf)) return false
            if (selectedCity && p.cidadeOrigem !== selectedCity) return false
            if (selectedDestination && p.destino !== selectedDestination) return false
            if (selectedProcedencia && p.procedencia !== selectedProcedencia) return false

            const dataParts = p.data.includes(".") ? p.data.split(".") : p.data.split("/")

            if (selectedMonth) {
                const monthNum = MONTH_MAP[selectedMonth]
                const dataMonth = dataParts[1]?.padStart(2, "0")
                if (dataMonth !== monthNum) return false
            }

            if (selectedYear) {
                const dataYear = dataParts[2]?.length === 2 ? `20${dataParts[2]}` : dataParts[2]
                if (dataYear !== selectedYear) return false
            }
            return true
        })
    }, [patients, selectedCity, selectedDestination, selectedProcedencia, selectedMonth, selectedYear])

    const stats = useMemo(() => {
        const cityStats: Record<string, number> = {}
        const dateStats: Record<string, number> = {}
        const procedenciaStats: Record<string, number> = {}
        let utiCount = 0
        let childrenCount = 0
        let residenciaCount = 0

        filteredPatients.forEach((p) => {
            const city = (p.cidadeOrigem || "NÃO INFORMADO").trim().toUpperCase()
            cityStats[city] = (cityStats[city] || 0) + 1

            const proc = (p.procedencia || "NÃO INFORMADO").trim().toUpperCase()
            procedenciaStats[proc] = (procedenciaStats[proc] || 0) + 1

            dateStats[p.data] = (dateStats[p.data] || 0) + 1

            const leito = (p.leito || "").toUpperCase()
            const destino = (p.destino || "").toUpperCase()
            if (leito.includes("UTI") || destino.includes("UTI")) utiCount++

            const idade = parseInt(String(p.idade).replace(/\D/g, "")) || 0
            if (idade >= 0 && idade <= 13) childrenCount++

            if (p.isResidencia === true || proc.includes("RESID") || proc === "CASA" || proc === "DOMICILIO") residenciaCount++
        })

        return {
            total: filteredPatients.length,
            utiCount,
            childrenCount,
            residenciaCount,
            cityStats,
            dateStats,
            procedenciaStats,
        }
    }, [filteredPatients])

    const chartData = useMemo(() => {
        const mapToChart = (stats: Record<string, number>, limit = 10) =>
            Object.entries(stats)
                .map(([name, count]) => ({
                    name: name.length > 20 ? name.substring(0, 20) + "..." : name,
                    fullName: name,
                    count,
                }))
                .sort((a, b) => b.count - a.count)
                .slice(0, limit)

        return {
            cities: mapToChart(stats.cityStats, 10),
            procedencias: mapToChart(stats.procedenciaStats, 10),
            destinos: [
                { name: "UTI", value: stats.utiCount },
                { name: "Enfermaria", value: stats.total - stats.utiCount },
            ],
            origens: [
                { name: "Residência", value: stats.residenciaCount },
                { name: "Outros", value: stats.total - stats.residenciaCount },
            ],
            idades: [
                { name: "Crianças (0-13)", value: stats.childrenCount },
                { name: "Adultos (14+)", value: stats.total - stats.childrenCount },
            ]
        }
    }, [stats])

    // Internações por data (as últimas datas com registro), para o mini gráfico
    const serie = Object.entries(stats.dateStats)
        .sort(([a], [b]) => paraIsoData(a).localeCompare(paraIsoData(b)))
        .map(([rotulo, qtd]) => ({ rotulo, qtd }))

    if (!mounted) return null

    return (
        <div className="space-y-4 pb-16">
            <CabecalhoPagina
                icon={ICONES.grafico}
                titulo="Dashboard de internações"
                descricao={new Date().toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" })}
                acoes={
                    <Button asChild variant="outline" className="h-9 rounded-lg">
                        <Link href="/internacoes">
                            <ArrowLeft aria-hidden className="h-4 w-4" />
                            Voltar para lista
                        </Link>
                    </Button>
                }
            />

            <BarraFerramentas fixa>
                <FilterButtons
                            cities={cities}
                            destinations={destinations}
                            procedencias={procedencias}
                            months={months}
                            years={years}
                            selectedCity={selectedCity}
                            selectedDestination={selectedDestination}
                            selectedProcedencia={selectedProcedencia}
                            selectedMonth={selectedMonth}
                            selectedYear={selectedYear}
                            onCityChange={setSelectedCity}
                            onDestinationChange={setSelectedDestination}
                            onProcedenciaChange={setSelectedProcedencia}
                            onMonthChange={setSelectedMonth}
                            onYearChange={setSelectedYear}
                        />
            </BarraFerramentas>

            <div className="grid grid-cols-12 gap-4">
                <div className="col-span-12 xl:col-span-8 min-w-0 grid">
                    <FaixaStatus rotulo="Resumo das internações" grade="h-full grid-cols-2 sm:grid-cols-4" itens={[
                        { titulo: "Total", valor: stats.total, detalhe: "pacientes", icon: ICONES.internacoes, onAbrir: rolarPara("graficos-internacoes"), rotuloAcao: "Ver gráficos" },
                        { titulo: "UTI", valor: stats.utiCount, detalhe: `${stats.total > 0 ? ((stats.utiCount / stats.total) * 100).toFixed(1) : 0}% do total`, icon: ICONES.uti },
                        { titulo: "Crianças", valor: stats.childrenCount, detalhe: "pediátrico", icon: Baby },
                        { titulo: "De residência", valor: stats.residenciaCount, detalhe: "direto", icon: Home },
                    ]} />
                </div>
                <div className="col-span-12 xl:col-span-4 min-w-0 grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
                    <CartaoIndicador titulo="Dias com internação" valor={Object.keys(stats.dateStats).length} detalhe="dias" icon={Activity}><MiniBarras serie={serie} /></CartaoIndicador>
                    <CartaoIndicador titulo="Cidades" valor={Object.keys(stats.cityStats).length} detalhe="de origem" icon={MapPin} />
                </div>
            </div>

            <div id="graficos-internacoes" className="scroll-mt-24">
            <DashboardCharts
                chartData={chartData}
                selectedProcedencia={selectedProcedencia}
                setSelectedProcedencia={setSelectedProcedencia}
                selectedCity={selectedCity}
                setSelectedCity={setSelectedCity}
            />
            </div>
        </div>
    )
}
