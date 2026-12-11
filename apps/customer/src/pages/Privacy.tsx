import { PolicyPage } from "./PolicyPage";

export default function Privacy() {
  return <PolicyPage title="Privacy"
    intro="We collect only what we need to take and deliver your orders, and we don't sell it."
    sections={[
      ["What we collect", [
        "Your mobile number, name, roll number, hostel and room.",
        "Your orders and payment status. Card and UPI details go straight to Cashfree; we don't receive them.",
        "Files you upload for printing.",
      ]],
      ["How it's used", [
        "To log you in, prepare and deliver your orders, send refunds and answer your questions.",
        "Our staff and riders see the details they need to deliver your order.",
        "Service providers process some of it for us: 2Factor (login SMS), Cashfree (payments), and our hosting and database providers.",
      ]],
      ["How long we keep it", [
        "Print files are deleted after the order is delivered or cancelled. Files you upload but don't order are deleted too.",
        "Orders and account details are kept for our records. Contact us to ask for your account to be deleted.",
      ]],
      ["On your device", ["We save your login and cart in your browser so that you don't have to start over. We don't use advertising cookies."]],
    ]} />;
}
