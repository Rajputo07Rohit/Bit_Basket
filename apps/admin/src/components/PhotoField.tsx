import { useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { ImagePlus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { api, MAX_PHOTO_BYTES, photoSrcSet, photoUrl } from "@bit/shared";
import { Button, cn } from "@bit/ui";

/**
 * Product photo: pick or drop an image (on a phone this can open the camera). It uploads to
 * Cloudinary straight away and the form keeps only the photo's URL.
 */
export function PhotoField({ value, onChange }: { value: string; onChange: (url: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const upload = useMutation({
    mutationFn: (file: File) => api.uploadProductImage(file),
    onSuccess: url => { onChange(url); toast.success("Photo uploaded. Save the product to keep it."); },
    onError: (e: Error) => toast.error(e.message),
  });

  const pick = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast.error("Choose a photo (JPG, PNG, WebP or HEIC)");
    if (file.size > MAX_PHOTO_BYTES) return toast.error("That photo is over 10 MB. Choose a smaller one.");
    upload.mutate(file);
  };

  return (
    <div className="grid gap-1.5">
      <span className="text-xs font-medium">Photo</span>
      <div
        onDragOver={e => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={e => { e.preventDefault(); setDragging(false); pick(e.dataTransfer.files[0]); }}
        className={cn("flex flex-wrap items-center gap-4 rounded-xl border border-dashed border-line p-3 transition-colors", dragging && "border-brand bg-brand-soft/40")}>
        <button type="button" onClick={() => input.current?.click()} disabled={upload.isPending} aria-label={value ? "Replace photo" : "Add photo"}
          className="grid size-28 shrink-0 place-items-center overflow-hidden rounded-lg bg-surface text-muted hover:text-brand disabled:opacity-60">
          {upload.isPending ? <span className="text-xs">Uploading…</span>
            : value ? <img src={photoUrl(value, 224)} srcSet={photoSrcSet(value, 112)} alt="" className="size-full object-contain" />
            : <ImagePlus className="size-8" />}
        </button>
        <div className="grid min-w-0 flex-1 gap-2">
          <p className="text-xs text-muted">
            Square photo on a plain background works best. Upload the original from your phone; the shop
            shows a sharp, small copy automatically. Up to 10 MB.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" loading={upload.isPending} onClick={() => input.current?.click()}>
              <Upload className="size-3.5" /> {value ? "Replace photo" : "Upload photo"}
            </Button>
            {value && !upload.isPending && (
              <Button size="sm" variant="ghost" className="text-danger" onClick={() => onChange("")}>
                <Trash2 className="size-3.5" /> Remove
              </Button>
            )}
          </div>
        </div>
        <input ref={input} type="file" accept="image/*" hidden
          onChange={e => { pick(e.target.files?.[0]); e.target.value = ""; }} />
      </div>
    </div>
  );
}
