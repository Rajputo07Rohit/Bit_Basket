import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, DEFAULT_ETA_MINUTES, DEFAULT_RUSH_EXTRA_MINUTES, toPaise, toRupees, type Settings as SettingsT } from "@bit/shared";
import { Button, Card, Input, Textarea } from "@bit/ui";
import { PageHeader, QueryView } from "../components/common";
import { useAction, useDepartments } from "../hooks";

const schema = z.object({
  deliveryFee: z.coerce.number<number>().min(0, "Can't be negative").max(1000),
  minOrder: z.coerce.number<number>().min(0, "Can't be negative"),
  codLimit: z.coerce.number<number>().min(0, "Can't be negative"),
  announcement: z.string().trim().max(300, "Keep it under 300 characters"),
  etaMinutes: z.coerce.number<number>().int("Whole minutes").min(1, "At least 1 minute").max(240, "At most 240 minutes"),
  rushExtraMinutes: z.coerce.number<number>().int("Whole minutes").min(0, "Can't be negative").max(240, "At most 240 minutes"),
});
type Form = z.infer<typeof schema>;

export default function Settings() {
  const q = useQuery({ queryKey: ["settings"], queryFn: () => api.getSettings() });
  return (
    <>
      <PageHeader title="Settings" description="Store-wide rules. Changes apply to new orders straight away." />
      <QueryView query={q} title="Couldn't load settings">{s => <SettingsForm settings={s} />}</QueryView>
    </>
  );
}

const toForm = (s: SettingsT): Form => ({
  deliveryFee: toRupees(s.deliveryFee), minOrder: toRupees(s.minOrder), codLimit: toRupees(s.codLimit),
  announcement: s.announcement, etaMinutes: s.etaMinutes ?? DEFAULT_ETA_MINUTES,
  rushExtraMinutes: s.rushExtraMinutes ?? DEFAULT_RUSH_EXTRA_MINUTES,
});

function SettingsForm({ settings }: { settings: SettingsT }) {
  const depts = useDepartments().data;
  const { register, handleSubmit, reset, formState: { errors, isDirty, dirtyFields } } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: toForm(settings),
  });
  // The fee is sent (and so copied to every department) when it was changed here, or when a
  // department charges something else, so saving always brings students' fee in line.
  const feeOutOfSync = (fee: number) => !depts || depts.some(d => d.deliveryFee !== fee);
  // Some department charges a different fee than the one saved here: allow saving to fix it.
  const drifted = !!depts && depts.some(d => d.deliveryFee !== settings.deliveryFee);
  const m = useAction((v: Form) => api.saveSettings({
    ...(dirtyFields.deliveryFee || feeOutOfSync(toPaise(v.deliveryFee)) ? { deliveryFee: toPaise(v.deliveryFee) } : {}),
    minOrder: toPaise(v.minOrder), codLimit: toPaise(v.codLimit), announcement: v.announcement,
    etaMinutes: v.etaMinutes, rushExtraMinutes: v.rushExtraMinutes,
  }), {
    invalidate: [["settings"], ["departments"]], success: "Settings saved",
    onSuccess: s => reset(toForm(s)),
  });
  return (
    <form onSubmit={handleSubmit(v => m.mutate(v))} noValidate>
      <Card className="grid max-w-2xl gap-4 sm:grid-cols-3">
        <Input label="Delivery fee (₹)" type="number" step="0.01" min={0} hint={drifted ? "Some departments charge a different fee. Save to apply this one to all." : "Saving a new fee applies it to every department"} error={errors.deliveryFee?.message} {...register("deliveryFee")} />
        <Input label="Delivery time (minutes)" type="number" min={1} max={240} hint="Shown at the top of the shop, e.g. 10 min" error={errors.etaMinutes?.message} {...register("etaMinutes")} />
        <Input label="Minimum order (₹)" type="number" step="0.01" min={0} hint="0 = no minimum" error={errors.minOrder?.message} {...register("minOrder")} />
        <Input label="Cash on delivery limit (₹)" type="number" step="0.01" min={0} hint="Bigger orders must pay online" error={errors.codLimit?.message} {...register("codLimit")} />
        <Input label="Rush mode extra time (minutes)" type="number" min={0} max={240} hint="Added to every delivery time while rush mode is on (switch it in the top bar)" error={errors.rushExtraMinutes?.message} {...register("rushExtraMinutes")} />
        <div className="sm:col-span-3">
          <Textarea label="Announcement banner" placeholder="e.g. Food is closed on Sunday" hint="Shown to students at the top of the shop. Leave empty to hide." error={errors.announcement?.message} {...register("announcement")} />
        </div>
        <div className="flex justify-end gap-2 sm:col-span-3">
          <Button variant="outline" disabled={!isDirty} onClick={() => reset()}>Discard</Button>
          <Button type="submit" disabled={!isDirty && !drifted} loading={m.isPending}>Save settings</Button>
        </div>
      </Card>
    </form>
  );
}
