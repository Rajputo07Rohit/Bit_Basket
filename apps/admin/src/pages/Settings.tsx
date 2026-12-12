import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, DEFAULT_ETA_MINUTES, toPaise, toRupees, type Settings as SettingsT } from "@bit/shared";
import { Button, Card, Input, Textarea } from "@bit/ui";
import { PageHeader, QueryView } from "../components/common";
import { useAction } from "../hooks";

const schema = z.object({
  deliveryFee: z.coerce.number<number>().min(0, "Can't be negative").max(1000),
  minOrder: z.coerce.number<number>().min(0, "Can't be negative"),
  codLimit: z.coerce.number<number>().min(0, "Can't be negative"),
  announcement: z.string().trim().max(300, "Keep it under 300 characters"),
  etaMinutes: z.coerce.number<number>().int("Whole minutes").min(1, "At least 1 minute").max(240, "At most 240 minutes"),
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
});

function SettingsForm({ settings }: { settings: SettingsT }) {
  const { register, handleSubmit, reset, formState: { errors, isDirty } } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: toForm(settings),
  });
  const m = useAction((v: Form) => api.saveSettings({ deliveryFee: toPaise(v.deliveryFee), minOrder: toPaise(v.minOrder), codLimit: toPaise(v.codLimit), announcement: v.announcement, etaMinutes: v.etaMinutes }), {
    invalidate: [["settings"], ["departments"]], success: "Settings saved",
    onSuccess: s => reset(toForm(s)),
  });
  return (
    <form onSubmit={handleSubmit(v => m.mutate(v))} noValidate>
      <Card className="grid max-w-2xl gap-4 sm:grid-cols-3">
        <Input label="Delivery fee (₹)" type="number" step="0.01" min={0} hint="Saving a new fee applies it to every department" error={errors.deliveryFee?.message} {...register("deliveryFee")} />
        <Input label="Delivery time (minutes)" type="number" min={1} max={240} hint="Shown at the top of the shop, e.g. 10 min" error={errors.etaMinutes?.message} {...register("etaMinutes")} />
        <Input label="Minimum order (₹)" type="number" step="0.01" min={0} hint="0 = no minimum" error={errors.minOrder?.message} {...register("minOrder")} />
        <Input label="Cash on delivery limit (₹)" type="number" step="0.01" min={0} hint="Bigger orders must pay online" error={errors.codLimit?.message} {...register("codLimit")} />
        <div className="sm:col-span-3">
          <Textarea label="Announcement banner" placeholder="e.g. Food is closed on Sunday" hint="Shown to students at the top of the shop. Leave empty to hide." error={errors.announcement?.message} {...register("announcement")} />
        </div>
        <div className="flex justify-end gap-2 sm:col-span-3">
          <Button variant="outline" disabled={!isDirty} onClick={() => reset()}>Discard</Button>
          <Button type="submit" disabled={!isDirty} loading={m.isPending}>Save settings</Button>
        </div>
      </Card>
    </form>
  );
}
