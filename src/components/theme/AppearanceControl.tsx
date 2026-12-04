import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";
import type { AppThemeMode } from "@/lib/appTheme";

const OPTIONS: { value: AppThemeMode; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
];

interface AppearanceControlProps {
  className?: string;
  compact?: boolean;
  tone?: "default" | "sidebar";
}

export function AppearanceControl({ className, compact = false, tone = "default" }: AppearanceControlProps) {
  const { theme, setTheme } = useTheme();
  const current = (theme as AppThemeMode | undefined) ?? "system";

  return (
    <div
      role="radiogroup"
      aria-label="Appearance"
      className={cn(
        "grid grid-cols-3 gap-1 rounded-xl border p-1",
        tone === "sidebar"
          ? "border-primary-foreground/20 bg-primary-foreground/10"
          : "border-border bg-muted",
        className,
      )}
    >
      {OPTIONS.map(({ value, label, icon: Icon }) => {
        const active = current === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => setTheme(value)}
            className={cn(
              "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
              compact && "min-h-10 px-1.5",
              tone === "sidebar"
                ? active
                  ? "bg-primary-foreground text-primary shadow-sm"
                  : "text-primary-foreground/80 hover:bg-primary-foreground/10 hover:text-primary-foreground"
                : active
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}