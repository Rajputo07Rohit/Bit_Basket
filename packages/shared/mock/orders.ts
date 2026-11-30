import { fakerEN_IN as faker } from "@faker-js/faker";
import type { Order, OrderStatus, PaymentMode } from "../types";
import { products } from "./products";
import { users } from "./users";
import { DELIVERY_FEE, SLOTS } from "../constants";

faker.seed(1811);

// Hand-written orders cover every status the customer tracking screen needs.
export const seedOrders: Order[] = [
  {
    id: "o1", orderNo: "BB10245", groupId: "g1", userId: "u1", departmentId: "d2",
    items: [{ productId: "p1", name: "Classmate A4 Notebook 172 pages", price: 6500, qty: 2 }],
    subtotal: 13000, deliveryFee: 1000, total: 14000, paymentMode: "upi", paymentStatus: "paid",
    status: "preparing",
    statusHistory: [
      { status: "placed", at: "2026-11-18T10:02:00+05:30" },
      { status: "accepted", at: "2026-11-18T10:04:00+05:30" },
      { status: "preparing", at: "2026-11-18T10:10:00+05:30" },
    ],
    address: { hostel: "Hostel 5", room: "204" }, slot: "10:30–11:00", createdAt: "2026-11-18T10:02:00+05:30",
  },
  {
    id: "o2", orderNo: "BB10246", groupId: "g2", userId: "u1", departmentId: "d3",
    items: [
      { productId: "p7", name: "Toothpaste 150 g", price: 9500, qty: 1 },
      { productId: "p8", name: "Instant Noodles (Pack of 4)", price: 5600, qty: 2 },
    ],
    subtotal: 20700, deliveryFee: 1000, total: 21700, paymentMode: "cod", paymentStatus: "pending",
    status: "placed",
    statusHistory: [{ status: "placed", at: "2026-11-18T10:20:00+05:30" }],
    address: { hostel: "Hostel 5", room: "204" }, slot: "11:00–11:30", createdAt: "2026-11-18T10:20:00+05:30",
  },
  {
    id: "o3", orderNo: "BB10240", groupId: "g3", userId: "u1", departmentId: "d1",
    items: [
      { productId: "p4", name: "B&W Print (A4, per page)", price: 200, qty: 40 },
      { productId: "p5", name: "Spiral Binding", price: 3000, qty: 1 },
    ],
    subtotal: 11000, deliveryFee: 1000, total: 12000, paymentMode: "upi", paymentStatus: "paid",
    status: "out_for_delivery", assignedTo: "s5",
    statusHistory: [
      { status: "placed", at: "2026-11-18T09:15:00+05:30" },
      { status: "accepted", at: "2026-11-18T09:16:00+05:30" },
      { status: "preparing", at: "2026-11-18T09:20:00+05:30" },
      { status: "ready", at: "2026-11-18T09:40:00+05:30" },
      { status: "out_for_delivery", at: "2026-11-18T09:45:00+05:30" },
    ],
    address: { hostel: "Hostel 5", room: "204" }, slot: "09:30–10:00", createdAt: "2026-11-18T09:15:00+05:30",
  },
  {
    id: "o4", orderNo: "BB10198", groupId: "g4", userId: "u1", departmentId: "d2",
    items: [
      { productId: "p3", name: "Scientific Calculator", price: 69900, qty: 1 },
      { productId: "p2", name: "Blue Ball Pen (Pack of 5)", price: 5000, qty: 1 },
    ],
    subtotal: 74900, deliveryFee: 1000, total: 75900, paymentMode: "card", paymentStatus: "paid",
    status: "delivered", assignedTo: "s6",
    statusHistory: [
      { status: "placed", at: "2026-11-15T18:02:00+05:30" },
      { status: "accepted", at: "2026-11-15T18:03:00+05:30" },
      { status: "preparing", at: "2026-11-15T18:05:00+05:30" },
      { status: "ready", at: "2026-11-15T18:12:00+05:30" },
      { status: "out_for_delivery", at: "2026-11-15T18:15:00+05:30" },
      { status: "delivered", at: "2026-11-15T18:28:00+05:30" },
    ],
    address: { hostel: "Hostel 5", room: "204" }, slot: "18:00–18:30", createdAt: "2026-11-15T18:02:00+05:30",
  },
  {
    id: "o5", orderNo: "BB10150", groupId: "g5", userId: "u1", departmentId: "d4",
    items: [{ productId: "p10", name: "Cold Coffee", price: 5000, qty: 2 }],
    subtotal: 10000, deliveryFee: 1000, total: 11000, paymentMode: "upi", paymentStatus: "refunded",
    status: "cancelled",
    statusHistory: [
      { status: "placed", at: "2026-11-12T21:10:00+05:30" },
      { status: "cancelled", at: "2026-11-12T21:12:00+05:30" },
    ],
    address: { hostel: "Hostel 5", room: "204" }, slot: "21:30–22:00", createdAt: "2026-11-12T21:10:00+05:30",
  },
];

// Extra history for the admin app (students, payments, reports).
const generated: Order[] = Array.from({ length: 40 }, (_, i): Order => {
  const user = faker.helpers.arrayElement(users.slice(1));
  const dept = faker.helpers.arrayElement(["d1", "d2", "d3", "d4"]);
  const picks = faker.helpers.arrayElements(products.filter(p => p.departmentId === dept), { min: 1, max: 3 });
  const items = picks.map(p => ({ productId: p.id, name: p.name, price: p.price, qty: faker.number.int({ min: 1, max: 3 }) }));
  const subtotal = items.reduce((t, x) => t + x.price * x.qty, 0);
  const created = faker.date.between({ from: "2026-11-11T09:00:00+05:30", to: "2026-11-17T22:00:00+05:30" });
  const cancelled = faker.number.int(10) === 0;
  const status: OrderStatus = cancelled ? "cancelled" : "delivered";
  const paymentMode: PaymentMode = faker.helpers.weightedArrayElement([
    { value: "upi", weight: 6 }, { value: "card", weight: 1 }, { value: "cod", weight: 3 },
  ]);
  const at = (min: number) => new Date(created.getTime() + min * 60_000).toISOString();
  return {
    id: `o${100 + i}`, orderNo: `BB${10100 + i}`, groupId: `g${100 + i}`, userId: user.id, departmentId: dept,
    items, subtotal, deliveryFee: DELIVERY_FEE, total: subtotal + DELIVERY_FEE,
    paymentMode,
    paymentStatus: cancelled ? (paymentMode === "cod" ? "pending" : "refunded") : "paid",
    status,
    statusHistory: cancelled
      ? [{ status: "placed", at: at(0) }, { status: "cancelled", at: at(3) }]
      : [
          { status: "placed", at: at(0) }, { status: "accepted", at: at(2) },
          { status: "preparing", at: at(5) }, { status: "ready", at: at(15) },
          { status: "out_for_delivery", at: at(18) }, { status: "delivered", at: at(30) },
        ],
    address: { hostel: user.hostel, room: user.room },
    slot: faker.helpers.arrayElement(SLOTS),
    createdAt: created.toISOString(),
    assignedTo: cancelled ? undefined : faker.helpers.arrayElement(["s5", "s6"]),
  };
});

export const orders: Order[] = [...seedOrders, ...generated].sort(
  (a, b) => +new Date(b.createdAt) - +new Date(a.createdAt),
);
