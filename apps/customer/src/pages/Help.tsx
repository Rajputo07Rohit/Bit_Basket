import { ChevronDown, Mail, MessageCircle, Phone } from "lucide-react";
import { Card } from "@bit/ui";
import { PageHeader } from "../layouts/PageHeader";

// Placeholder support contacts; replace with the real numbers before launch.
const WHATSAPP = "919000000000";
const SUPPORT_EMAIL = "support@bitbasket.in";

const FAQ: [string, string][] = [
  ["How long does delivery take?", "Most orders arrive in 20–30 minutes. Each department shows its delivery time, and you pick a slot at checkout."],
  ["Why did my order split into 2 deliveries?", "Items from different departments (say Print and Food) are packed at different counters, so each comes as its own delivery with its own small fee."],
  ["Can I cancel my order?", "Yes, free of charge until the shop starts preparing it. Open the order and tap Cancel. Paid orders are refunded to the same UPI or card in 3–5 days."],
  ["How do prints work?", "Upload a PDF on the Print page, choose B&W or colour, sides, copies and binding. We print and deliver it like any other order."],
  ["Is cash on delivery available?", "Yes, for orders up to ₹500. Please keep exact change ready if you can."],
  ["Something is missing or damaged", "Message us on WhatsApp with your order number and a photo. We'll replace it or refund you."],
];

export default function Help() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
      <PageHeader title="Help & support" sub="We usually reply within 10 minutes" fallback="/profile" />

      <div className="grid gap-3 sm:grid-cols-2">
        <a href={`https://wa.me/${WHATSAPP}?text=${encodeURIComponent("Hi BIT Basket, I need help with my order")}`} target="_blank" rel="noreferrer"
          className="flex items-center gap-3 rounded-card bg-linear-to-br from-brand-light to-brand-dark p-4 text-white shadow-float">
          <MessageCircle className="size-7" />
          <span><span className="block font-display font-bold">Chat on WhatsApp</span><span className="text-xs opacity-90">Fastest way to reach us</span></span>
        </a>
        <a href={`mailto:${SUPPORT_EMAIL}`} className="flex items-center gap-3 rounded-card border border-line/70 bg-card p-4 shadow-card hover:border-brand/40">
          <Mail className="size-6 text-brand" />
          <span><span className="block font-display font-bold">Email us</span><span className="text-xs text-muted">{SUPPORT_EMAIL}</span></span>
        </a>
      </div>

      <Card className="p-0">
        <h2 className="px-4 pt-4 text-base font-bold">Frequently asked</h2>
        <div className="divide-y divide-line/70">
          {FAQ.map(([q, a]) => (
            <details key={q} className="group px-4 py-3.5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold [&::-webkit-details-marker]:hidden">
                {q}<ChevronDown className="size-4 shrink-0 text-muted transition-transform group-open:rotate-180" />
              </summary>
              <p className="mt-2 text-sm text-muted">{a}</p>
            </details>
          ))}
        </div>
      </Card>

      <p className="flex items-center justify-center gap-1.5 text-xs text-muted"><Phone className="size-3.5" /> Shop counter: 9 am – 11 pm, every day</p>
    </div>
  );
}
