"use client"

import { memo, useMemo } from "react"
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Cell, LabelList } from "recharts"
import { MapPin, Home, Baby, Inbox } from "lucide-react"
import { Bloco, Grade, ICONES } from "@/components/pagina"
import { Secao } from "@/components/central-dashboards/ui"

const CustomTooltip = memo(({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    const fullName = payload[0]?.payload?.fullName || label
    return (
      <div className="bg-card border rounded-lg shadow-xs p-3">
        <p className="font-semibold text-foreground text-sm">{fullName}</p>
        <p className="text-foreground font-semibold text-2xl tabular-nums">{payload[0].value}</p>
        <p className="text-xs text-muted-foreground">Internações confirmadas</p>
      </div>
    )
  }
  return null
})
CustomTooltip.displayName = "CustomTooltip"

interface DashboardChartsProps {
  chartData: any
  selectedProcedencia: string | null
  setSelectedProcedencia: (v: string | null) => void
  selectedCity: string | null
  setSelectedCity: (v: string | null) => void
}

export function DashboardCharts({
  chartData,
  selectedProcedencia,
  setSelectedProcedencia,
  selectedCity,
  setSelectedCity
}: DashboardChartsProps) {
  
  // Adaptable height calculation
  const procHeight = useMemo(() => Math.max(350, (chartData.procedencias?.length || 0) * 55 + 100), [chartData.procedencias])
  const cityHeight = useMemo(() => Math.max(350, (chartData.cities?.length || 0) * 55 + 100), [chartData.cities])

  const EmptyState = ({ message }: { message: string }) => (
    <div className="h-full w-full flex flex-col items-center justify-center gap-2 py-10">
      <Inbox aria-hidden className="h-8 w-8 text-muted-foreground" />
      <p className="text-sm text-muted-foreground text-center">{message}</p>
    </div>
  )

  return (
    <Grade>
      <Bloco largura={6}>
        <Secao icon={ICONES.procedencia} titulo="Procedência" detalhe="Clique em uma barra para filtrar" acao={selectedProcedencia && (
            <button
              type="button"
              onClick={() => setSelectedProcedencia(null)}
              className="h-8 rounded-lg border border-input px-3 text-xs font-medium hover:bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              Limpar filtro
            </button>
          )}>
          <div style={{ height: procHeight }} className="w-full">
            {chartData.procedencias?.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData.procedencias} layout="vertical" margin={{ left: 0, right: 40, top: 8, bottom: 8 }}>
                  <XAxis type="number" hide />
                  <YAxis dataKey="name" type="category" width={120} tick={{ fontSize: 12, fill: "var(--foreground)" }} axisLine={false} tickLine={false} />
                  <Tooltip content={<CustomTooltip />} cursor={{ fill: "var(--muted)" }} />
                  <Bar
                    dataKey="count"
                    radius={[0, 4, 4, 0]}
                    barSize={20}
                    onClick={(data) => setSelectedProcedencia(selectedProcedencia === data.fullName ? null : data.fullName)}
                    className="cursor-pointer"
                  >
                    {chartData.procedencias.map((entry: any, index: number) => (
                      <Cell key={index} fill="var(--chart)" opacity={selectedProcedencia && selectedProcedencia !== entry.fullName ? 0.3 : 1} />
                    ))}
                    <LabelList dataKey="count" position="right" offset={8} style={{ fill: "var(--foreground)", fontWeight: 600, fontSize: 13 }} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyState message="Nenhuma procedência encontrada" />
            )}
          </div>
        </Secao>
      </Bloco>
      <Bloco largura={6}>
        <Secao icon={MapPin} titulo="Cidades de origem" detalhe="Clique em uma barra para filtrar" acao={selectedCity && (
            <button
              type="button"
              onClick={() => setSelectedCity(null)}
              className="h-8 rounded-lg border border-input px-3 text-xs font-medium hover:bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              Limpar filtro
            </button>
          )}>
          <div style={{ height: cityHeight }} className="w-full">
            {chartData.cities?.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData.cities} layout="vertical" margin={{ left: 0, right: 40, top: 8, bottom: 8 }}>
                  <XAxis type="number" hide />
                  <YAxis dataKey="name" type="category" width={120} tick={{ fontSize: 12, fill: "var(--foreground)" }} axisLine={false} tickLine={false} />
                  <Tooltip content={<CustomTooltip />} cursor={{ fill: "var(--muted)" }} />
                  <Bar
                    dataKey="count"
                    radius={[0, 4, 4, 0]}
                    barSize={20}
                    onClick={(data) => setSelectedCity(selectedCity === data.fullName ? null : data.fullName)}
                    className="cursor-pointer"
                  >
                    {chartData.cities.map((entry: any, index: number) => (
                      <Cell key={index} fill="var(--chart)" opacity={selectedCity && selectedCity !== entry.fullName ? 0.3 : 1} />
                    ))}
                    <LabelList dataKey="count" position="right" offset={8} style={{ fill: "var(--foreground)", fontWeight: 600, fontSize: 13 }} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyState message="Nenhuma cidade encontrada" />
            )}
          </div>
        </Secao>
      </Bloco>
      <Bloco largura={12}>
        <div className="grid gap-4 md:grid-cols-3">
        {[
          { title: "Destino", data: chartData.destinos, icon: ICONES.destino },
          { title: "Origem casa", data: chartData.origens, icon: Home },
          { title: "Faixa etária", data: chartData.idades, icon: Baby },
        ].map((item) => {
          const total = item.data.reduce((acc: number, d: any) => acc + d.value, 0)
          return (
            <Secao key={item.title} icon={item.icon} titulo={item.title}>
              {total === 0 ? (
                <p className="py-4 text-center text-sm text-muted-foreground">Sem dados no período.</p>
              ) : (
                <ul className="space-y-3">
                  {item.data.map((d: any) => (
                    <li key={d.name}>
                      <div className="flex justify-between gap-3 text-sm">
                        <span className="font-medium text-foreground">{d.name}</span>
                        <span className="tabular-nums text-muted-foreground">
                          <span className="font-semibold text-foreground">{d.value}</span> ({Math.round((d.value / total) * 100)}%)
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full bg-chart" style={{ width: `${(d.value / total) * 100}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Secao>
          )
        })}
        </div>
      </Bloco>
    </Grade>
  )
}
