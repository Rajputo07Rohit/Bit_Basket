import { BUSINESS } from "../contact";
import { PolicyPage } from "./PolicyPage";

export default function Terms() {
  return <PolicyPage title="Terms & Conditions"
    intro={`These terms apply when you use ${BUSINESS.site} or order from ${BUSINESS.name}. By placing an order, you agree to them.`}
    sections={[
      ["Your account", [
        "You log in with your mobile number and a code sent by SMS. Don't share the code with anyone.",
        "Please give your real name, hostel and room number so that we can deliver to you.",
        "We may switch off cash on delivery, or close an account, if orders are repeatedly refused or the service is misused.",
      ]],
      ["Orders and prices", [
        "All prices are in Indian rupees (INR). The total, including the delivery fee, is shown before you place the order.",
        "Items from different departments are separate orders, each with its own delivery fee.",
        "Orders depend on stock and opening hours. If we can't fulfil a paid order, we cancel it and refund you in full.",
      ]],
      ["Payment", [
        "Online payments (UPI and cards) are handled by Cashfree Payments. We never see or store your card or UPI details.",
        "An online order that isn't paid within about 30 minutes is cancelled automatically.",
        "Cash on delivery is available up to the limit shown at checkout.",
      ]],
      ["Delivery", [
        "We deliver to hostels on the BIT Mesra campus. There is no courier shipping.",
        "Delivery times shown are estimates; busy hours and bad weather can make them longer.",
      ]],
      ["Printing", [
        "You must have the right to print what you upload. Please don't upload anything illegal.",
        "Check your file and print options before ordering: we print exactly what you upload.",
      ]],
      ["Law", [
        "These terms follow the laws of India. Disputes are handled by the courts in Ranchi, Jharkhand.",
        "We may update these terms; the version on this page applies to new orders.",
      ]],
    ]} />;
}
