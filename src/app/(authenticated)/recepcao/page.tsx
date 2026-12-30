"use client"

import Link from "next/link"
import { Bloco, CabecalhoPagina, Grade, ICONES, Selo } from "@/components/pagina"
import { cn } from "@/lib/utils"

const submodules = [
    { name: "Consulta", href: "/recepcao/consulta", icon: ICONES.consulta, desc: "Primeira consulta: agendamento, chegada e vagas." },
    { name: "Retorno", href: "/recepcao/retorno", icon: ICONES.retorno, desc: "Retornos: agendamento, chegada e vagas." },
    { name: "Exames", href: "/recepcao/exames", icon: ICONES.exames, desc: "Agendamento e acompanhamento de exames." },
]

export default function RecepcaoPage() {
    return (
        <div className="space-y-4">
            <CabecalhoPagina icon={ICONES.hospital} titulo="Módulo de Recepção" descricao="Selecione um submódulo para continuar." />

            <Grade className="items-stretch">
                {submodules.map((m, i) => {
                    const destaque = i === 0
                    return (
                        <Bloco key={m.href} largura={destaque ? 6 : 3} className="flex flex-col">
                            <Link href={m.href} className={cn("group flex flex-1 flex-col gap-8 p-6 min-h-56 rounded-3xl border transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2", destaque ? "bg-primary border-primary text-primary-foreground hover:bg-brand-strong" : "bg-card border-border/60 text-foreground hover:border-primary")}>
                                <span className="flex items-start justify-between gap-3">
                                    <Selo icon={m.icon} className={cn("h-14 w-14 rounded-2xl", destaque && "bg-white text-primary")} />
                                    <span aria-hidden className={cn("h-11 w-11 grid place-items-center rounded-full", destaque ? "bg-white text-primary" : "bg-muted text-foreground")}>
                                        <ICONES.avancar className="h-5 w-5" />
                                    </span>
                                </span>
                                <span className="mt-auto">
                                    <span className={cn("block font-semibold tracking-tight", destaque ? "text-4xl" : "text-2xl")}>{m.name}</span>
                                    <span className={cn("block text-sm", destaque ? "text-white/85" : "text-muted-foreground")}>{m.desc}</span>
                                </span>
                            </Link>
                        </Bloco>
                    )
                })}
            </Grade>
        </div>
    )
}
