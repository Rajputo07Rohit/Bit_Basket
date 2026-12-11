import { Outlet } from "react-router-dom";
import { Logo } from "@bit/ui";
import { PublicLinks } from "./PublicLinks";
import { TopBar } from "./TopBar";

const perks = [
  { emoji: "🖨️", title: "Prints", text: "Upload a PDF, get it at your door" },
  { emoji: "✏️", title: "Stationery", text: "Notebooks, pens, lab files" },
  { emoji: "🧺", title: "Hostel essentials", text: "Till 11 pm, every day" },
  { emoji: "🍔", title: "Food", text: "Late-night canteen cravings" },
];

/** Phones: single column with a soft brand glow. Laptops: brand panel left, form right. */
export function AuthLayout() {
  return (
    <div className="flex min-h-dvh flex-col bg-card">
      <TopBar />
      <div className="flex flex-1">
        <aside className="relative hidden w-1/2 max-w-2xl flex-col justify-between overflow-hidden bg-linear-to-br from-brand-light via-brand to-brand-dark p-10 text-white lg:flex xl:p-14">
          <Logo className="[&_span.text-brand]:text-accent" markClassName="size-10 ring-2 ring-white/30 rounded-[23%]" />
          <div>
            <h2 className="font-display text-4xl leading-[1.1] font-extrabold xl:text-5xl">Campus essentials,<br />delivered to <span className="text-accent">your room.</span></h2>
            <p className="mt-3 max-w-md text-base opacity-90">No more walking to the shop between classes. Order in a few taps, track it live.</p>
            <ul className="mt-8 grid max-w-lg grid-cols-2 gap-3">
              {perks.map(p => (
                <li key={p.title} className="rounded-2xl bg-white/12 p-4 backdrop-blur-sm ring-1 ring-white/15">
                  <span className="text-3xl">{p.emoji}</span>
                  <p className="mt-2 font-display font-bold">{p.title}</p>
                  <p className="text-xs opacity-85">{p.text}</p>
                </li>
              ))}
            </ul>
          </div>
          <p className="text-xs opacity-80">Made for BIT Mesra students 💚</p>
        </aside>

        <div className="relative flex flex-1 justify-center overflow-hidden px-6 pt-12 pb-8 sm:items-center sm:pt-8">
          {/* Soft brand glow behind the form on phones */}
          <div aria-hidden className="pointer-events-none absolute -top-40 left-1/2 size-[28rem] -translate-x-1/2 rounded-full bg-brand/15 blur-3xl lg:hidden" />
          <div className="relative flex w-full max-w-sm flex-col sm:min-h-[34rem]">
            <Logo className="mb-10 lg:hidden" markClassName="size-11" />
            <Outlet />
            <PublicLinks className="mt-6" />
          </div>
        </div>
      </div>
    </div>
  );
}
