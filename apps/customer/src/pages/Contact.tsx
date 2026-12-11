import { Clock, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { Card } from "@bit/ui";
import { BUSINESS, showPhone, telLink, whatsappLink } from "../contact";

const ROWS = [
  { icon: Phone, label: "Phone", text: showPhone(BUSINESS.phone), href: telLink(BUSINESS.phone) },
  { icon: MessageCircle, label: "WhatsApp", text: showPhone(BUSINESS.whatsapp), href: whatsappLink() },
  { icon: Mail, label: "Email", text: BUSINESS.email, href: `mailto:${BUSINESS.email}` },
  { icon: MapPin, label: "Address", text: BUSINESS.address },
  { icon: Clock, label: "Hours", text: BUSINESS.hours },
];

export default function Contact() {
  return (
    <>
      <h1 className="text-2xl font-extrabold">Contact us</h1>
      <p className="mt-1 text-sm text-muted">{BUSINESS.name} delivers prints, stationery, hostel essentials and food to students at BIT Mesra.</p>
      <Card className="mt-5 p-0">
        <ul className="divide-y divide-line/70">
          {ROWS.map(({ icon: Icon, label, text, href }) => (
            <li key={label} className="flex items-center gap-4 p-4">
              <Icon className="size-5 shrink-0 text-brand" aria-hidden />
              <div className="min-w-0">
                <p className="text-xs text-muted">{label}</p>
                {href ? <a href={href} className="font-semibold break-words hover:underline">{text}</a> : <p className="font-semibold">{text}</p>}
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
