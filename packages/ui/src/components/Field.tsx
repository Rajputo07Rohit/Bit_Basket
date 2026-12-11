import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { cn } from "../cn";

interface FieldProps { label?: ReactNode; error?: string; hint?: ReactNode }

const control = (error?: string) => cn(
  "w-full rounded-xl border bg-card px-3.5 text-base text-ink sm:text-sm placeholder:text-muted outline-none transition",
  "focus:border-brand focus:ring-2 focus:ring-brand/20 disabled:bg-surface disabled:text-muted",
  error ? "border-danger" : "border-line",
);

function Wrap({ id, label, error, hint, children }: FieldProps & { id: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      {label && <label htmlFor={id} className="text-xs font-medium text-ink">{label}</label>}
      {children}
      {error ? <p id={`${id}-err`} className="text-xs text-danger">{error}</p>
        : hint ? <p className="text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & FieldProps>(
  ({ label, error, hint, className, id, ...rest }, ref) => {
    const auto = useId(); const fid = id ?? auto;
    return (
      <Wrap id={fid} label={label} error={error} hint={hint}>
        <input ref={ref} id={fid} aria-invalid={!!error} aria-describedby={error ? `${fid}-err` : undefined}
          className={cn(control(error), "h-11", className)} {...rest} />
      </Wrap>
    );
  },
);
Input.displayName = "Input";

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & FieldProps>(
  ({ label, error, hint, className, id, children, ...rest }, ref) => {
    const auto = useId(); const fid = id ?? auto;
    return (
      <Wrap id={fid} label={label} error={error} hint={hint}>
        <select ref={ref} id={fid} aria-invalid={!!error} className={cn(control(error), "h-11 pr-8", className)} {...rest}>
          {children}
        </select>
      </Wrap>
    );
  },
);
Select.displayName = "Select";

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & FieldProps>(
  ({ label, error, hint, className, id, ...rest }, ref) => {
    const auto = useId(); const fid = id ?? auto;
    return (
      <Wrap id={fid} label={label} error={error} hint={hint}>
        <textarea ref={ref} id={fid} aria-invalid={!!error} className={cn(control(error), "min-h-20 py-2", className)} {...rest} />
      </Wrap>
    );
  },
);
Textarea.displayName = "Textarea";
