import { useRef, type ClipboardEvent, type KeyboardEvent } from "react";
import { cn } from "@bit/ui";

/** Six single-digit boxes with auto-advance, backspace and paste support. */
export function OtpInput({ value, onChange, length = 6, error, disabled }: {
  value: string; onChange: (v: string) => void; length?: number; error?: boolean; disabled?: boolean;
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = value.padEnd(length, " ").slice(0, length).split("");
  const focus = (i: number) => refs.current[Math.max(0, Math.min(length - 1, i))]?.focus();

  const setAt = (i: number, d: string) => {
    const next = digits.slice(); next[i] = d || " ";
    onChange(next.join("").replace(/\s+$/, ""));
  };

  const onKey = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[i].trim()) { e.preventDefault(); setAt(i - 1, ""); focus(i - 1); }
    if (e.key === "ArrowLeft") focus(i - 1);
    if (e.key === "ArrowRight") focus(i + 1);
  };

  const onPaste = (e: ClipboardEvent) => {
    const text = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, length);
    if (!text) return;
    e.preventDefault(); onChange(text); focus(text.length);
  };

  return (
    <div className="flex justify-between gap-2" onPaste={onPaste}>
      {digits.map((d, i) => (
        <input key={i} ref={el => { refs.current[i] = el; }}
          inputMode="numeric" autoComplete={i === 0 ? "one-time-code" : "off"} maxLength={1}
          aria-label={`Digit ${i + 1}`} disabled={disabled} autoFocus={i === 0}
          value={d.trim()}
          onChange={e => {
            const v = e.target.value.replace(/\D/g, "").slice(-1);
            setAt(i, v); if (v) focus(i + 1);
          }}
          onKeyDown={e => onKey(i, e)}
          onFocus={e => e.target.select()}
          className={cn("h-14 w-full min-w-0 rounded-xl border bg-card text-center font-display text-xl font-bold outline-none transition",
            "focus:border-brand focus:ring-2 focus:ring-brand/20",
            error ? "border-danger" : "border-line")} />
      ))}
    </div>
  );
}
