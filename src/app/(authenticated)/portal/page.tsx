import { redirect } from "next/navigation"

// A antiga página de módulos foi substituída pela sidebar e pelo Dashboard
export default function PortalPage() {
  redirect("/dashboard")
}
