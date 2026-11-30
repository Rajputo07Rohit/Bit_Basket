import { useState } from "react";
import { MapPin } from "lucide-react";
import { HOSTELS } from "@bit/shared";
import { Button, Input, Select, Sheet } from "@bit/ui";

export interface Address { hostel: string; room: string }

/** Delivery address for this order. Changing it here doesn't touch the saved profile. */
export function AddressCard({ value, onChange, name, phone }: { value: Address; onChange: (a: Address) => void; name: string; phone: string }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const roomOk = /^[A-Za-z]?\d{1,4}[A-Za-z]?$/.test(draft.room.trim());

  return (
    <div className="flex items-start gap-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand"><MapPin className="size-5" /></span>
      <div className="min-w-0 flex-1">
        <p className="font-display font-bold">{value.hostel}, Room {value.room}</p>
        <p className="truncate text-xs text-muted">{name} · {phone}</p>
      </div>
      <Sheet side="bottom" open={open} onOpenChange={o => { setOpen(o); if (o) setDraft(value); }} title="Deliver to"
        description="Only for this order. Edit your profile to change it permanently."
        trigger={<Button variant="outline" size="sm">Change</Button>}
        className="mx-auto max-w-lg"
        footer={<Button className="w-full" disabled={!roomOk || !draft.hostel} onClick={() => { onChange({ hostel: draft.hostel, room: draft.room.trim() }); setOpen(false); }}>Deliver here</Button>}>
        <div className="grid grid-cols-[1fr_7rem] gap-3">
          <Select label="Hostel" value={draft.hostel} onChange={e => setDraft(d => ({ ...d, hostel: e.target.value }))}>
            {HOSTELS.map(h => <option key={h}>{h}</option>)}
          </Select>
          <Input label="Room" inputMode="numeric" value={draft.room} onChange={e => setDraft(d => ({ ...d, room: e.target.value }))}
            error={roomOk ? undefined : "e.g. 204"} />
        </div>
      </Sheet>
    </div>
  );
}
