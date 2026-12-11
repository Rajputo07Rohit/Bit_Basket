import { PolicyPage } from "./PolicyPage";

export default function Refunds() {
  return <PolicyPage title="Refunds & Cancellations"
    intro="You can cancel for free until we start preparing your order. If you've already paid online, the money goes back to the same UPI or card."
    sections={[
      ["Cancelling an order", [
        "Open the order in the app and tap Cancel order. This works until the shop starts preparing it.",
        "Once preparation has started, an order can't be cancelled in the app. Print jobs are made just for you, so they can't be cancelled after that point.",
        "If we have to cancel (for example, an item is out of stock), you get a full refund.",
      ]],
      ["Missing, damaged or wrong items", [
        "Message us on WhatsApp with your order number and a photo within 24 hours of delivery.",
        "We'll replace the item or refund you. This includes bad prints that were our mistake.",
        "We can't refund prints that came out as ordered but had a mistake in the uploaded file or the options chosen.",
      ]],
      ["When you get the money", [
        "Refunds for cancelled online orders are started right away and usually reach you in 3–5 working days. Your bank may take longer.",
        "Refunds for cash orders are paid back in cash or by UPI.",
        "If a payment goes through after its order was cancelled, it's refunded automatically.",
      ]],
    ]} />;
}
