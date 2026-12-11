import type { PaymentSession } from "@bit/shared";

type CashfreeSdk = (o: { mode: "production" | "sandbox" }) => {
  checkout: (o: { paymentSessionId: string; redirectTarget: "_self" }) => Promise<{ error?: { message?: string } } | undefined>;
};
declare global { interface Window { Cashfree?: CashfreeSdk } }

let loading: Promise<CashfreeSdk> | undefined;
/** Cashfree's own script, loaded from their server only when someone pays. */
function loadSdk() {
  loading ??= new Promise<CashfreeSdk>((resolve, reject) => {
    const fail = () => { loading = undefined; s.remove(); reject(new Error("Couldn't load the payment page. Check your connection and try again.")); };
    const s = document.createElement("script");
    s.src = "https://sdk.cashfree.com/js/v3/cashfree.js";
    s.onload = () => (window.Cashfree ? resolve(window.Cashfree) : fail());
    s.onerror = fail;
    document.head.append(s);
  });
  return loading;
}

/** Goes to Cashfree's payment page. They send the student back to /payment/<groupId>. */
export async function openCashfree({ mode, sessionId }: Extract<PaymentSession, { kind: "cashfree" }>): Promise<never> {
  const sdk = await loadSdk();
  const res = await sdk({ mode }).checkout({ paymentSessionId: sessionId, redirectTarget: "_self" });
  if (res?.error) throw new Error(res.error.message ?? "Couldn't open the payment page. Please try again.");
  return new Promise<never>(() => { /* the browser is leaving this page */ });
}
