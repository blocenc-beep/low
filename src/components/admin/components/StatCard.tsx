import { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface StatCardProps {
  title: string;
  value: string | number;
  icon: LucideIcon;
  trend?: "up" | "down" | "neutral";
  trendValue?: string;
  variant?: "default" | "success" | "danger" | "warning" | "info";
  className?: string;
}

export const StatCard = ({
  title,
  value,
  icon: Icon,
  trend,
  trendValue,
  variant = "default",
  className,
}: StatCardProps) => {
  const variantStyles = {
    default: "bg-card border-border",
    success: "bg-success/10 border-success/20",
    danger: "bg-destructive/10 border-destructive/20",
    warning: "bg-yellow-500/10 border-yellow-500/20",
    info: "bg-primary/10 border-primary/20",
  };

  const iconColors = {
    default: "text-muted-foreground",
    success: "text-success",
    danger: "text-destructive",
    warning: "text-yellow-500",
    info: "text-primary",
  };

  const valueColors = {
    default: "text-foreground",
    success: "text-success",
    danger: "text-destructive",
    warning: "text-yellow-500",
    info: "text-primary",
  };

  return (
    <div
      className={cn(
        "p-4 rounded-xl border transition-all hover:scale-[1.02]",
        variantStyles[variant],
        className
      )}
    >
      <div className="flex items-center justify-between mb-2">
        <Icon className={cn("w-5 h-5", iconColors[variant])} />
        {trend && trendValue && (
          <span
            className={cn(
              "text-xs px-1.5 py-0.5 rounded-full",
              trend === "up" && "bg-success/20 text-success",
              trend === "down" && "bg-destructive/20 text-destructive",
              trend === "neutral" && "bg-muted text-muted-foreground"
            )}
          >
            {trend === "up" && "↑"}
            {trend === "down" && "↓"}
            {trendValue}
          </span>
        )}
      </div>
      <div className={cn("text-2xl font-bold", valueColors[variant])}>
        {value}
      </div>
      <div className="text-xs text-muted-foreground mt-1">{title}</div>
    </div>
  );
};
