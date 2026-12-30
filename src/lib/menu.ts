// Itens do menu e filtro de permissões, usados pelo trilho lateral e pelas pílulas do topo.
import { ICONES } from "@/components/pagina"
import { Ticket } from "lucide-react"

export const MENU = [
  { id: "dashboard", href: "/dashboard", label: "Dashboard", icon: ICONES.dashboard, grupo: "inicio" },
  { id: "senhas", href: "/senhas", label: "Senhas", icon: Ticket, grupo: "Atendimento" },
  { id: "internacoes", href: "/internacoes", label: "Internações", icon: ICONES.internacoes, grupo: "Atendimento" },
  { id: "triagem", href: "/triagem", label: "Triagem", icon: ICONES.triagem, grupo: "Atendimento" },
  // A Recepção aparece direto pelos seus submódulos (módulo/sub = permissão da recepcionista)
  { id: "consulta", href: "/recepcao/consulta", label: "Consulta", icon: ICONES.consulta, grupo: "Atendimento", modulo: "RECEPCAO", sub: "CONSULTA" },
  { id: "retorno", href: "/recepcao/retorno", label: "Retorno", icon: ICONES.retorno, grupo: "Atendimento", modulo: "RECEPCAO", sub: "RETORNO" },
  { id: "exames", href: "/recepcao/exames", label: "Exames", icon: ICONES.exames, grupo: "Diagnóstico", modulo: "RECEPCAO", sub: "EXAMES" },
  { id: "resultados", href: "/resultados", label: "Entrega", icon: ICONES.entrega, grupo: "Diagnóstico" },
  { id: "pacientes", href: "/pacientes", label: "Pacientes", icon: ICONES.pacientes, grupo: "Gestão" },
  { id: "admin", href: "/admin", label: "Admin", icon: ICONES.admin, grupo: "Gestão" },
]

export const GRUPOS = ["inicio", "Atendimento", "Diagnóstico", "Gestão"]

export function menuDoUsuario(user: { role: string; allowedModules?: string[]; allowedSubmodules?: string[] } | null | undefined) {
  if (user?.role === "admin") return MENU
  const subs = (user?.allowedSubmodules || []).filter((x) => ["CONSULTA", "RETORNO", "EXAMES"].includes(x))
  return MENU.filter((item) => {
    if (item.modulo) {
      // Submódulo da Recepção: precisa do módulo e, se houver submódulos marcados, do próprio
      return !!user?.allowedModules?.includes(item.modulo) && (subs.length === 0 || subs.includes(item.sub!))
    }
    return (
      item.id === "dashboard" ||
      // quem atende alguma fila também vê as senhas dela
      (item.id === "senhas" && !!user?.allowedModules?.some((m) => ["RECEPCAO", "TRIAGEM", "INTERNACOES", "INTERNAÇÕES"].includes(m))) ||
      item.id === "resultados" ||
      !!user?.allowedModules?.includes(item.id.toUpperCase()) ||
      !!user?.allowedModules?.includes(item.label.toUpperCase())
    )
  })
}
