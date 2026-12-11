import { useEffect, useRef, useState } from "react";
import { Camera, X } from "lucide-react";
import { toast } from "sonner";
import { MAX_PRINT_COPIES, PASSPORT_MAX_PX, PASSPORT_PER_SET, PRINT_RATES, computePrintPrice, formatPrice, passportOptions } from "@bit/shared";
import { Button, Card } from "@bit/ui";
import { CopiesStepper } from "./PrintOptions";

/**
 * Phone photos are often 3–8 MB. Passport prints need far less, so the photo is redrawn as a
 * JPEG of at most PASSPORT_MAX_PX on the long side (~300–600 KB) before upload.
 */
async function shrinkToJpeg(file: File): Promise<File> {
  const img = await createImageBitmap(file).catch(() => { throw new Error("Couldn't open that photo. Try a JPG or PNG."); });
  const scale = Math.min(1, PASSPORT_MAX_PX / Math.max(img.width, img.height));
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(img.width * scale), height: Math.round(img.height * scale) });
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; // transparent PNGs get a white background
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  img.close();
  const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, "image/jpeg", 0.92));
  if (!blob) throw new Error("Couldn't prepare that photo");
  return new File([blob], `${file.name.replace(/\.[^.]+$/, "") || "photo"}.jpg`, { type: "image/jpeg" });
}

/** Upload a photo and pick how many sets of 5. The page holds the choice, so it can add the photos and a PDF together. */
export function PassportPhotos({ closed, photo, onPhoto, sets, onSets, onAdd, busy }: {
  closed: boolean; photo: File | null; onPhoto: (f: File | null) => void;
  sets: number; onSets: (n: number) => void; onAdd: () => void; busy?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState("");
  const total = computePrintPrice(1, passportOptions(sets)).total;

  useEffect(() => {
    if (!photo) return setPreview("");
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  const pick = async (f?: File) => {
    if (!f) return;
    if (!f.type.startsWith("image/")) return toast.error("Choose a photo (JPG or PNG)");
    try { onPhoto(await shrinkToJpeg(f)); }
    catch (e) { toast.error((e as Error).message); }
  };

  return (
    <Card className="mt-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-bold">📷 Passport-size photos</h2>
        <p className="text-sm font-semibold text-brand-dark">{formatPrice(PRINT_RATES.passportSet)} for {PASSPORT_PER_SET} pcs</p>
      </div>
      <p className="mt-1 text-xs text-muted">
        Upload a passport size photo in jpeg format.
      </p>

      <div className="mt-4 grid gap-4 sm:grid-cols-[8rem_1fr] sm:items-center">
        {photo ? (
          <div className="relative size-32">
            <img src={preview || undefined} alt="Your photo" className="size-32 rounded-xl border border-line object-cover" />
            <button type="button" aria-label="Remove photo" onClick={() => onPhoto(null)}
              className="absolute -top-2 -right-2 grid size-7 place-items-center rounded-full bg-card text-muted shadow-card hover:text-danger"><X className="size-4" /></button>
          </div>
        ) : (
          <button type="button" disabled={closed} onClick={() => input.current?.click()}
            className="grid size-32 place-items-center rounded-xl border-2 border-dashed border-brand/30 bg-card text-brand hover:border-brand/60 hover:bg-brand-soft/40 disabled:opacity-50">
            <span className="grid justify-items-center gap-1 text-xs font-semibold"><Camera className="size-7" /> Add photo</span>
          </button>
        )}
        <div className="grid gap-3">
          <CopiesStepper label="Sets" hint={`${PASSPORT_PER_SET} photos per set · up to ${MAX_PRINT_COPIES}`} value={sets} onChange={onSets} />
          <Button disabled={!photo || closed} loading={busy} onClick={onAdd}>
            {sets * PASSPORT_PER_SET} photos · {formatPrice(total)}
          </Button>
        </div>
      </div>
      <input ref={input} type="file" accept="image/*" hidden onChange={e => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
    </Card>
  );
}
