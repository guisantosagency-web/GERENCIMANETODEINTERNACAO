"use client"

import { useState } from "react"
import { useAuth } from "@/lib/auth-context"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { format, startOfToday } from "date-fns"
import { ptBR } from "date-fns/locale"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { CabecalhoPagina, ICONES } from "@/components/pagina"
import { ConsultationForm } from "@/components/consultation-form"
import { ConsultationControlBoard } from "@/components/consultation-control-board"
import { PatientRegistry } from "@/components/patient-registry"
import { DoctorSlotsManager } from "@/components/doctor-slots-manager"
import type { ModuloConsulta } from "@/lib/modulo-consulta"

export function ModuloConsultaPage({ modulo }: { modulo: ModuloConsulta }) {
    const retorno = modulo === "Retorno"
    const { user } = useAuth()
    // Vagas: admin ou recepcionista com a permissão (retorno ? "VAGAS_RETORNO" : "VAGAS_CONSULTA") (ficha da recepcionista no Admin)
    const podeGerenciarVagas = user?.role === "admin" || !!user?.allowedSubmodules?.includes((retorno ? "VAGAS_RETORNO" : "VAGAS_CONSULTA"))

    const abas = [
        { value: "agendamento", rotulo: retorno ? "Novo Retorno" : "Novo Agendamento", icon: ICONES.agendar },
        { value: "controle", rotulo: "Quadro de Controle", icon: ICONES.fila },
        { value: "pacientes", rotulo: "Cadastro de Pacientes", icon: ICONES.pacientes },
        ...(podeGerenciarVagas ? [{ value: "vagas", rotulo: "Vagas", icon: ICONES.vagas }] : []),
    ]

    return (
        <div className="space-y-4">
            <Tabs defaultValue="agendamento" className="w-full gap-4">
                <CabecalhoPagina
                    icon={retorno ? ICONES.retorno : ICONES.consulta}
                    titulo={retorno ? "Retornos" : "Consultas"}
                    descricao="Recepção: cadastro e controle de agendamentos"
                    acoes={
                        <TabsList className="grid h-auto w-[calc(100vw-2rem)] max-w-full grid-cols-2 gap-1 rounded-3xl bg-card p-1 sm:flex sm:w-fit sm:flex-wrap">
                            {abas.map(a => (
                                <TabsTrigger
                                    key={a.value}
                                    value={a.value}
                                    className="h-10 sm:flex-none justify-start sm:justify-center gap-2 rounded-full border-0 px-4 text-sm font-medium whitespace-normal sm:whitespace-nowrap text-left leading-tight text-muted-foreground data-[state=active]:bg-brand-strong data-[state=active]:font-semibold data-[state=active]:text-white data-[state=active]:shadow-none"
                                >
                                    <a.icon className="h-4 w-4" />
                                    {a.rotulo}
                                </TabsTrigger>
                            ))}
                        </TabsList>
                    }
                />

                <TabsContent value="agendamento" className="mt-0 outline-none">
                    <ConsultationForm modulo={modulo} />
                </TabsContent>

                <TabsContent value="controle" className="mt-0 outline-none">
                    <ConsultationControlBoard modulo={modulo} />
                </TabsContent>

                <TabsContent value="pacientes" className="mt-0 outline-none">
                    <PatientRegistry />
                </TabsContent>

                {podeGerenciarVagas && (
                    <TabsContent value="vagas" className="mt-0 outline-none">
                        <DoctorSlotsManager modulo={modulo} />
                    </TabsContent>
                )}
            </Tabs>
        </div>
    )
}
