import { memo } from "react"
import { cn } from "@/lib/utils"
import type { LucideIcon } from "lucide-react"

interface StatCardProps {
  title: string
  value: string | number
  subtitle?: string
  icon: LucideIcon
  variant?: "primary" | "secondary" | "accent" | "warning"
  className?: string
}

export const StatCard = memo(function StatCard({ title, value, subtitle, icon: Icon, className }: StatCardProps) {
  return (
    <div className={cn("min-w-0 rounded-xl border bg-card p-4 shadow-xs", className)}>
      <p className="flex items-center gap-2 text-sm font-medium text-secondary-foreground">
        <Icon aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground" />
        {title}
      </p>
      <p className={cn("mt-2 text-[32px] font-semibold leading-none tabular-nums", value === 0 ? "text-muted-foreground" : "text-foreground")}>{value}</p>
      {subtitle && <p className="mt-1.5 text-xs text-muted-foreground">{subtitle}</p>}
    </div>
  )
})
StatCard.displayName = "StatCard"
