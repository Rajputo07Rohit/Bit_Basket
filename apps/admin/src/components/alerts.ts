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
  if (on) { speaker(); speak("Voice alerts are on"); } else stopAlarm();
}

let ctx: AudioContext | undefined;
let out: AudioNode | undefined;
/**
 * Audio output with a compressor in front, so the ring can run at full volume without
 * crackling. Created on first use; the browser only allows sound after a click on the page.
 */
function speaker() {
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
  if (!out) {
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -6; comp.knee.value = 0; comp.ratio.value = 12;
    comp.attack.value = 0.002; comp.release.value = 0.1;
    const master = ctx.createGain();
    master.gain.value = 1;
    comp.connect(master).connect(ctx.destination);
    out = comp;
  }
  return { ctx, out };
}

const RING_MS = 1600;
/**
 * One loud phone-style ring: two bursts of a fast two-tone warble. Square waves sound much
 * louder than smooth beeps at the same volume, so the alert carries across a busy shop.
 */
function ring() {
  try {
    const { ctx, out } = speaker();
    for (const offset of [0, 0.8]) {
      const t0 = ctx.currentTime + offset;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(1, t0 + 0.02);
      gain.gain.setValueAtTime(1, t0 + 0.6);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.68);
      gain.connect(out);
      for (const [freq, type] of [[1000, "square"], [1500, "sawtooth"]] as const) {
        const osc = ctx.createOscillator();
        osc.type = type;
        // Switch between two pitches 20 times a second, like an old desk phone.
        for (let i = 0; i < 14; i++) osc.frequency.setValueAtTime(i % 2 ? freq * 1.25 : freq, t0 + i * 0.05);
        osc.connect(gain);
        osc.start(t0); osc.stop(t0 + 0.7);
      }
    }
  } catch { /* no audio on this device */ }
}

let blockedWarned = false;
function speak(text: string, onDone?: () => void) {
  if (!("speechSynthesis" in window)) { onDone?.(); return; }
  const u = new SpeechSynthesisUtterance(text);
  const voices = speechSynthesis.getVoices();
  u.voice = voices.find(v => v.lang === "en-IN") ?? voices.find(v => v.lang.startsWith("en")) ?? null;
  u.lang = u.voice?.lang ?? "en-IN";
  u.rate = 0.95;
  u.volume = 1; // the loudest speech allows; the ring in between does the rest
  u.onend = () => onDone?.();
  u.onerror = e => {
    // Browsers only allow sound after the page has been clicked once.
    if (e.error === "not-allowed" && !blockedWarned) {
      blockedWarned = true;
      toast.info("Click anywhere on the page to turn on voice alerts for new orders.");
    }
    onDone?.();
  };
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}

/** How long a new-order alarm keeps ringing if nobody stops it. */
export const ALARM_MS = 120_000;
const ALARM_TOAST = "order-alarm";
let alarm: { until: number; timer?: number; cycle: number } | undefined;

/** Stops the ringing and the voice. Any click or key press on the page also stops it. */
export function stopAlarm() {
  if (!alarm) return;
  clearTimeout(alarm.timer);
  alarm = undefined;
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  toast.dismiss(ALARM_TOAST);
  document.removeEventListener("pointerdown", stopAlarm, true);
  document.removeEventListener("keydown", stopAlarm, true);
}

/**
 * Rings, reads the order out, rings again… for up to two minutes, until someone on the
 * page clicks, presses a key or taps Stop. A newer order restarts it with the new message.
 */
function startAlarm(alert: Alert) {
  stopAlarm();
  const me = { until: Date.now() + ALARM_MS, cycle: 0 } as NonNullable<typeof alarm>;
  alarm = me;
  const next = (ms: number, fn: () => void) => { if (alarm === me) me.timer = window.setTimeout(fn, ms); };
  const cycle = () => {
    if (alarm !== me) return;
    if (Date.now() >= me.until) { stopAlarm(); return; }
    ring();
    next(RING_MS + 150, () => {
      // Speech can stall in some browsers, so move on after 12 s even without onend.
      let done = false;
      const after = () => { if (done) return; done = true; next(700, cycle); };
      speak(alert.say, after);
      next(12_000, after);
    });
  };
  toast.success(alert.show, {
    id: ALARM_TOAST, duration: ALARM_MS,
    action: { label: "Stop", onClick: () => stopAlarm() },
  });
  cycle();
  // Wait a moment before listening, so the click that is already happening doesn't stop it.
  setTimeout(() => {
    if (alarm !== me) return;
    document.addEventListener("pointerdown", stopAlarm, true);
    document.addEventListener("keydown", stopAlarm, true);
  }, 300);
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
    if (on) startAlarm(alert); else toast.success(alert.show);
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
