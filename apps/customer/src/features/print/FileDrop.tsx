import { useRef, useState, type DragEvent } from "react";
import { FileText, UploadCloud, X } from "lucide-react";
import { MAX_PRINT_FILE_MB } from "@bit/shared";
import { cn } from "@bit/ui";

/** Drag-and-drop or tap-to-pick PDF input. */
export function FileDrop({ file, onFile, onClear, disabled, busy }: {
  file: File | null; onFile: (f: File) => void; onClear: () => void; disabled?: boolean; busy?: boolean;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  const onDrop = (e: DragEvent) => {
    e.preventDefault(); setOver(false);
    const f = e.dataTransfer.files[0];
    if (f && !disabled) onFile(f);
  };

  if (file) {
    return (
      <div className="flex items-center gap-3 rounded-card border border-brand/30 bg-brand-soft/50 p-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-card text-danger shadow-card"><FileText className="size-6" /></span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{file.name}</p>
          <p className="text-xs text-muted">{(file.size / 1024 / 1024).toFixed(1)} MB · PDF{busy && " · reading pages…"}</p>
        </div>
        <button type="button" onClick={onClear} aria-label="Remove file" className="grid size-9 place-items-center rounded-lg text-muted hover:bg-card hover:text-danger"><X className="size-5" /></button>
      </div>
    );
  }

  return (
    <button type="button" disabled={disabled} onClick={() => ref.current?.click()}
      onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={onDrop}
      className={cn("flex w-full flex-col items-center gap-2 rounded-card border-2 border-dashed px-4 py-10 text-center transition-colors",
        over ? "border-brand bg-brand-soft" : "border-brand/30 bg-card hover:border-brand/60 hover:bg-brand-soft/40",
        disabled && "pointer-events-none opacity-50")}>
      <span className="grid size-14 place-items-center rounded-2xl bg-brand-soft text-brand"><UploadCloud className="size-7" /></span>
      <span className="font-display text-base font-bold">Tap to upload your PDF</span>
      <span className="text-xs text-muted"><span className="max-md:hidden">or drag it here · </span>PDF up to {MAX_PRINT_FILE_MB} MB</span>
      <input ref={ref} type="file" accept="application/pdf,.pdf" hidden
        onChange={e => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ""; }} />
    </button>
  );
}
