import { useEffect, useRef, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { formatPrice, type Order } from "@bit/shared";

const SOUND_KEY = "bitbasket-admin-voice";
const listeners = new Set<() => void>();

const readSound = () => { try { return localStorage.getItem(SOUND_KEY) !== "off"; } catch { return true; } };
let soundOn = readSound();

/** Voice alerts on/off, remembered on this device. On by default. */
export const useSoundOn = () => useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb); }, () => soundOn);
export function setSoundOn(on: boolean) {
  soundOn = on;
  try { localStorage.setItem(SOUND_KEY, on ? "on" : "off"); } catch { /* private mode */ }
  listeners.forEach(l => l());
  // Turning it on is a click, which also lets the browser play sound from now on.
  if (on) speak("Voice alerts are on");
}

let ctx: AudioContext | undefined;
/** Two short rising beeps, so the alert is heard even before the voice starts. */
function chime() {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    [880, 1320].forEach((freq, i) => {
      const osc = ctx!.createOscillator(), gain = ctx!.createGain();
      const t = ctx!.currentTime + i * 0.18;
      osc.frequency.value = freq; osc.type = "sine";
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.35, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      osc.connect(gain).connect(ctx!.destination);
      osc.start(t); osc.stop(t + 0.17);
    });
  } catch { /* no audio on this device */ }
}

let blockedWarned = false;
function speak(text: string) {
  if (!("speechSynthesis" in window)) return;
  const u = new SpeechSynthesisUtterance(text);
  const voices = speechSynthesis.getVoices();
  u.voice = voices.find(v => v.lang === "en-IN") ?? voices.find(v => v.lang.startsWith("en")) ?? null;
  u.lang = u.voice?.lang ?? "en-IN";
  u.rate = 0.95;
  u.onerror = e => {
    // Browsers only allow sound after the page has been clicked once.
    if (e.error === "not-allowed" && !blockedWarned) {
      blockedWarned = true;
      toast.info("Click anywhere on the page to turn on voice alerts for new orders.");
    }
  };
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}

/** "BB10023" → "B B 1 0 0 2 3", so it's read out letter by letter. */
const spell = (orderNo: string) => orderNo.split("").join(" ");

/** What to show on screen and what to read out. */
export interface Alert { show: string; say: string }

/**
 * Announces orders that weren't in the previous poll. The first load only remembers what's
 * there, so opening the app doesn't read out every waiting order.
 */
export function useOrderAlerts(orders: Order[] | undefined, describe: (o: Order) => Alert, many: (n: number) => Alert) {
  const seen = useRef<Set<string> | null>(null);
  const on = useSoundOn();
  useEffect(() => {
    if (!orders) return;
    if (!seen.current) { seen.current = new Set(orders.map(o => o.id)); return; }
    const fresh = orders.filter(o => !seen.current!.has(o.id));
    orders.forEach(o => seen.current!.add(o.id));
    if (!fresh.length) return;
    const alert = fresh.length === 1 ? describe(fresh[0]) : many(fresh.length);
    toast.success(alert.show);
    if (on) { chime(); setTimeout(() => speak(alert.say), 450); }
  }, [orders, describe, many, on]);
}

const rupees = (o: Order) => `${formatPrice(o.total).replace("₹", "")} rupees`;

export const newOrderAlert = (deptName: (o: Order) => string | undefined) => (o: Order): Alert => ({
  show: `New order ${o.orderNo} · ${deptName(o) ?? ""} · ${formatPrice(o.total)}${o.paymentMode === "cod" ? " · COD" : ""}`,
  say: `New order received. ${spell(o.orderNo)}. ${deptName(o) ?? ""}. ${rupees(o)}${o.paymentMode === "cod" ? ", cash on delivery" : ""}.`,
});
export const manyOrdersAlert = (n: number): Alert => ({ show: `${n} new orders`, say: `${n} new orders received.` });

export const newDeliveryAlert = (o: Order): Alert => ({
  show: `New delivery ${o.orderNo} · ${o.address.hostel}, room ${o.address.room}`,
  say: `New delivery assigned. ${spell(o.orderNo)}. ${o.address.hostel}, room ${o.address.room}.`,
});
export const manyDeliveriesAlert = (n: number): Alert => ({ show: `${n} new deliveries`, say: `${n} new deliveries assigned to you.` });
