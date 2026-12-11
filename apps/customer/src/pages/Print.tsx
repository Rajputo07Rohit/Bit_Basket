import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { api, MAX_PRINT_FILE_MB, MAX_PRINT_INSTRUCTIONS, MAX_PRINT_PAGES, PRINT_DEPT_ID, computePrintPrice, describePrint, formatPrice, passportOptions, type PrintOptions as Opts } from "@bit/shared";
import { Button, Card, Input, Textarea } from "@bit/ui";
import { useDeptMap } from "../hooks/useDepartments";
import { useCart } from "../features/cart/cartStore";
import { FileDrop } from "../features/print/FileDrop";
import { CopiesStepper, PrintOptions } from "../features/print/PrintOptions";
import { BindingDialog } from "../features/print/BindingDialog";
import { PriceSummary } from "../features/print/PriceSummary";
import { PassportPhotos } from "../features/print/PassportPhotos";
import { countPdfPages } from "../features/print/pdfPages";
import { ClosedBanner } from "../features/catalog/ClosedBanner";
import { PageHeader } from "../layouts/PageHeader";
import { MobileActionBar } from "../layouts/MobileActionBar";

const DEFAULTS: Opts = { color: "bw", sides: "single", copies: 1, binding: "none" };

export default function Print() {
  const navigate = useNavigate();
  const add = useCart(s => s.add);
  const dept = useDeptMap().map[PRINT_DEPT_ID];
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState(0);
  const [reading, setReading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [opts, setOpts] = useState<Opts>(DEFAULTS);
  const [askBinding, setAskBinding] = useState(false);
  const [instructions, setInstructions] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [sets, setSets] = useState(1);
  const closed = dept ? !dept.isOpen : false;
  const photoTotal = photo ? computePrintPrice(1, passportOptions(sets)).total : 0;
  const total = computePrintPrice(pages, opts).total;
  const pdfReady = !!file && !reading && pages >= 1 && pages <= MAX_PRINT_PAGES;
  // A PDF, passport photos, or both: everything chosen goes to the cart together.
  const ready = !closed && (file ? pdfReady : !!photo);
  const next = () => {
    if (file && !pdfReady) return void toast.error(reading ? "Still reading your PDF, one moment" : "Enter how many pages of your PDF to print");
    if (file) setAskBinding(true);
    else void addToCart();
  };

  const pick = async (f: File) => {
    if (!/\.pdf$/i.test(f.name) && f.type !== "application/pdf") return toast.error("Please choose a PDF file");
    if (f.size > MAX_PRINT_FILE_MB * 1024 * 1024) return toast.error(`File is over ${MAX_PRINT_FILE_MB} MB. Try saving it as a smaller PDF (e.g. "Reduce file size" in your PDF app) first.`);
    setFile(f); setReading(true); setPages(0);
    try {
      const n = await countPdfPages(f);
      setPages(n);
      if (!n) toast.info("Couldn't count pages automatically, please enter the page count");
    } catch (e) {
      toast.error((e as Error).message); setFile(null);
    } finally { setReading(false); }
  };

  /** Uploads the PDF and/or photo (the shop prints from these copies), then adds them all to the cart. */
  const addToCart = async () => {
    if (!ready || uploading) return;
    setUploading(true);
    try {
      const jobs: Parameters<typeof add>[0][] = [];
      if (file) {
        const { fileId, pages: filePages } = await api.uploadPrintFile(file);
        if (filePages > 0 && pages > filePages) {
          setPages(filePages);
          setAskBinding(false);
          toast.error(`This file has ${filePages} pages. Please check the page count.`);
          return;
        }
        jobs.push({
          productId: `print-${fileId}`, deptId: PRINT_DEPT_ID, price: total,
          name: `${file.name} · ${describePrint(pages, opts)}`,
          print: { fileName: file.name, pages, fileId, ...opts, ...(instructions.trim() && { instructions: instructions.trim() }) },
        });
      }
      if (photo) {
        const o = passportOptions(sets);
        const { fileId } = await api.uploadPrintFile(photo);
        jobs.push({
          productId: `print-${fileId}`, deptId: PRINT_DEPT_ID, price: photoTotal,
          name: `${photo.name} · ${describePrint(1, o)}`,
          print: { fileName: photo.name, pages: 1, fileId, ...o },
        });
      }
      jobs.forEach(add);
      setAskBinding(false);
      toast.success(jobs.length > 1 ? "Print job and passport photos added to cart" : file ? "Print job added to cart" : "Passport photos added to cart");
      navigate("/cart");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="pb-24 lg:pb-0">
      <PageHeader title="🖨️ Print & deliver" sub={dept ? `Ready in about ${dept.etaMinutes} min · delivered to your room` : undefined} />
      {closed && dept && <div className="mb-4"><ClosedBanner dept={dept} /></div>}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <div className="flex min-w-0 flex-col gap-5">
          <Card>
            <h2 className="mb-3 text-base font-bold">1 · Upload</h2>
            <FileDrop file={file} onFile={pick} busy={reading} disabled={closed} onClear={() => { setFile(null); setPages(0); }} />
            {file && !reading && (
              <div className="mt-3 grid grid-cols-[1fr_7rem] items-end gap-3">
                <p className="text-xs text-muted">{pages ? "Pages detected from your file. Change it if you only need some pages." : "Enter how many pages to print."}</p>
                <Input label="Pages" type="number" inputMode="numeric" min={1} max={MAX_PRINT_PAGES} value={pages || ""}
                  onChange={e => setPages(Math.max(0, Math.min(MAX_PRINT_PAGES, Number(e.target.value) || 0)))}
                  error={pages > 0 ? undefined : "Required"} />
              </div>
            )}
          </Card>

          <Card>
            <h2 className="mb-4 text-base font-bold">2 · Print options</h2>
            <PrintOptions value={opts} onChange={setOpts} />
          </Card>

          <Card>
            <h2 className="mb-4 text-base font-bold">3 · Number of copies</h2>
            <CopiesStepper value={opts.copies} onChange={copies => setOpts({ ...opts, copies })} />
          </Card>

          <Card>
            <h2 className="mb-1 text-base font-bold">4 · Instructions <span className="font-normal text-muted">(optional)</span></h2>
            <Textarea aria-label="Printing instructions" rows={6} maxLength={MAX_PRINT_INSTRUCTIONS}
              placeholder="Instruction- E.g.- Please specify page numbers for Colour and Black & White printing. For example: Pages 2, 4, 5, 7 – Colour; Pages 1, 3, 6, 8, 9, 10 – Black & White. Or any other instructions."
              hint={`${instructions.length}/${MAX_PRINT_INSTRUCTIONS} · The print shop reads this before printing.`}
              value={instructions} onChange={e => setInstructions(e.target.value)} />
          </Card>
        </div>

        <Card className="lg:sticky lg:top-24">
          <h2 className="mb-3 text-base font-bold">5 · Review</h2>
          <PriceSummary pages={pages} options={opts} photoSets={photo ? sets : 0} />
          <Button className="mt-4 hidden w-full lg:flex" disabled={!ready} loading={uploading && !askBinding} onClick={next}>{!file && photo ? "Add to cart" : "Continue"} <ArrowRight className="size-4" /></Button>
          <p className="mt-3 flex items-start gap-2 text-xs text-muted"><ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-brand" /> Your file is only used for this print and deleted after delivery.</p>
        </Card>
      </div>

      <PassportPhotos closed={closed} photo={photo} onPhoto={setPhoto} sets={sets} onSets={setSets} onAdd={next} busy={uploading && !askBinding} />

      <BindingDialog open={askBinding} onOpenChange={o => !uploading && setAskBinding(o)} pages={pages} options={opts} extra={photoTotal}
        onChange={binding => setOpts({ ...opts, binding })} onConfirm={addToCart} loading={uploading} />

      {/* Sticky action bar on phones and tablets */}
      <MobileActionBar className="md:block md:pb-[calc(0.75rem+env(safe-area-inset-bottom))] lg:hidden">
        <div className="shrink-0"><p className="text-[11px] text-muted">Total</p><p className="font-display text-lg font-extrabold tabular-nums">{formatPrice(total + photoTotal)}</p></div>
        <Button className="flex-1" disabled={!ready} loading={uploading && !askBinding} onClick={next}>{file ? "Continue" : photo ? "Add to cart" : "Upload a PDF first"} {(file || photo) && <ArrowRight className="size-4" />}</Button>
      </MobileActionBar>
    </div>
  );
}
