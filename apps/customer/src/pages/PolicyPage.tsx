import { Card } from "@bit/ui";
import { BUSINESS, showPhone } from "../contact";

export type Section = [title: string, points: string[]];

export function PolicyPage({ title, intro, sections }: { title: string; intro: string; sections: Section[] }) {
  return (
    <>
      <h1 className="text-2xl font-extrabold">{title}</h1>
      <p className="mt-1 text-xs text-muted">Last updated: 11 December 2026</p>
      <Card className="mt-5 flex flex-col gap-6 text-sm leading-relaxed">
        <p>{intro}</p>
        {sections.map(([heading, points]) => (
          <section key={heading}>
            <h2 className="text-base font-bold">{heading}</h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-muted">{points.map(p => <li key={p}>{p}</li>)}</ul>
          </section>
        ))}
        <section>
          <h2 className="text-base font-bold">Questions?</h2>
          <p className="mt-2 text-muted">Call {showPhone(BUSINESS.phone)}, WhatsApp {showPhone(BUSINESS.whatsapp)} or email {BUSINESS.email}. {BUSINESS.name}, {BUSINESS.address}.</p>
        </section>
      </Card>
    </>
  );
}
