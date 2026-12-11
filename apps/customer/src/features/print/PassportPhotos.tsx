import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Camera, X } from "lucide-react";
import { toast } from "sonner";
import {
  api, MAX_PRINT_COPIES, MAX_PRINT_INSTRUCTIONS, PASSPORT_MAX_PX, PASSPORT_PER_SET, PRINT_DEPT_ID, PRINT_RATES, computePrintPrice, describePrint, formatPrice,
  type PrintOptions,
} from "@bit/shared";
import { Button, Card, Input } from "@bit/ui";
import { useCart } from "../cart/cartStore";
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

/** Upload a photo, pick how many sets of 5, add to cart. */
export function PassportPhotos({ closed }: { closed: boolean }) {
  const navigate = useNavigate();
  const add = useCart(s => s.add);
  const input = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [sets, setSets] = useState(1);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const opts: PrintOptions = { color: "color", sides: "single", copies: sets, binding: "none", passport: true };
  const total = computePrintPrice(1, opts).total;

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const pick = async (f?: File) => {
    if (!f) return;
    if (!f.type.startsWith("image/")) return toast.error("Choose a photo (JPG or PNG)");
    try {
      const jpeg = await shrinkToJpeg(f);
      setPhoto(jpeg); setPreview(URL.createObjectURL(jpeg));
    } catch (e) { toast.error((e as Error).message); }
  };

  const addToCart = async () => {
    if (!photo || busy) return;
    setBusy(true);
    try {
      const { fileId } = await api.uploadPrintFile(photo);
      add({
        productId: `print-${fileId}`, deptId: PRINT_DEPT_ID, price: total,
        name: `${photo.name} · ${describePrint(1, opts)}`,
        print: { fileName: photo.name, pages: 1, fileId, ...opts, ...(note.trim() && { instructions: note.trim() }) },
      });
      toast.success("Passport photos added to cart");
      navigate("/cart");
    } catch (e) {
      toast.error((e as Error).message);
    } finally { setBusy(false); }
  };

  return (
    <Card className="mt-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-bold">📷 Passport-size photos</h2>
        <p className="text-sm font-semibold text-brand-dark">{formatPrice(PRINT_RATES.passportSet)} for {PASSPORT_PER_SET} pcs</p>
      </div>
      <p className="mt-1 text-xs text-muted">
        Upload a clear front-facing photo on a plain light background. We crop it to passport size and print in colour.
      </p>

      <div className="mt-4 grid gap-4 sm:grid-cols-[8rem_1fr] sm:items-center">
        {photo ? (
          <div className="relative size-32">
            <img src={preview} alt="Your photo" className="size-32 rounded-xl border border-line object-cover" />
            <button type="button" aria-label="Remove photo" onClick={() => { setPhoto(null); setPreview(""); }}
              className="absolute -top-2 -right-2 grid size-7 place-items-center rounded-full bg-card text-muted shadow-card hover:text-danger"><X className="size-4" /></button>
          </div>
        ) : (
          <button type="button" disabled={closed} onClick={() => input.current?.click()}
            className="grid size-32 place-items-center rounded-xl border-2 border-dashed border-brand/30 bg-card text-brand hover:border-brand/60 hover:bg-brand-soft/40 disabled:opacity-50">
            <span className="grid justify-items-center gap-1 text-xs font-semibold"><Camera className="size-7" /> Add photo</span>
          </button>
        )}
        <div className="grid gap-3">
          <Input aria-label="Instructions for the photos" placeholder="Instructions (optional), e.g. white background"
            maxLength={MAX_PRINT_INSTRUCTIONS} value={note} onChange={e => setNote(e.target.value)} />
          <CopiesStepper label="Sets" hint={`${PASSPORT_PER_SET} photos per set · up to ${MAX_PRINT_COPIES}`} value={sets} onChange={setSets} />
          <Button disabled={!photo || closed} loading={busy} onClick={addToCart}>
            Add {sets * PASSPORT_PER_SET} photos · {formatPrice(total)}
          </Button>
        </div>
      </div>
      <input ref={input} type="file" accept="image/*" hidden onChange={e => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
    </Card>
  );
}
