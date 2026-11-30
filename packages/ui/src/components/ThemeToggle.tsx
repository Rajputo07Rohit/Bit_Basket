import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme, type ThemeMode } from "../theme";
import { cn } from "../cn";

const options: { value: ThemeMode; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
];

/** Three-way Light / Dark / System switch. `compact` shows icons only. */
export function ThemeToggle({ compact, className }: { compact?: boolean; className?: string }) {
  const { mode, setTheme } = useTheme();
  return (
    <div role="radiogroup" aria-label="Theme" className={cn("inline-flex rounded-xl border border-line bg-surface p-0.5", className)}>
      {options.map(({ value, label, icon: Icon }) => {
        const active = mode === value;
        return (
          <button key={value} type="button" role="radio" aria-checked={active} aria-label={label} title={label}
            onClick={() => setTheme(value)}
            className={cn("flex flex-1 items-center justify-center gap-1.5 rounded-[10px] text-xs font-medium transition-colors",
              compact ? "size-7" : "h-8 px-3",
              active ? "bg-card text-ink shadow-sm" : "text-muted hover:text-ink")}>
            <Icon className="size-3.5" aria-hidden />
            {!compact && label}
          </button>
        );
      })}
    </div>
  );
}
