import type { Product } from "../types";

type P = Omit<Product, "isActive" | "image"> & { image?: string };
const p = (x: P): Product => ({ image: `/img/${x.slug}.webp`, isActive: true, ...x });

// Edge cases on purpose: low stock (p2), out of stock (p6), discounts (p1, p3), closed dept (Food).
export const products: Product[] = [
  // ── Stationery (d2)
  p({ id: "p1", slug: "classmate-notebook-a4", name: "Classmate A4 Notebook 172 pages", departmentId: "d2", price: 6500, mrp: 7500, stock: 40, lowStockAt: 10, unit: "1 pc", image: "/img/notebook.webp", tags: ["notebook", "register"] }),
  p({ id: "p2", slug: "reynolds-blue-pen-pack", name: "Blue Ball Pen (Pack of 5)", departmentId: "d2", price: 5000, mrp: 5000, stock: 6, lowStockAt: 10, unit: "5 pcs", image: "/img/pens.webp", tags: ["pen"] }),
  p({ id: "p3", slug: "scientific-calculator", name: "Scientific Calculator", departmentId: "d2", price: 69900, mrp: 79500, stock: 12, lowStockAt: 3, unit: "1 pc", image: "/img/calc.webp", tags: ["calculator"] }),
  p({ id: "p11", slug: "a4-sheets-ream", name: "A4 Paper Ream 500 sheets", departmentId: "d2", price: 32000, mrp: 35000, stock: 15, lowStockAt: 5, unit: "500 sheets", tags: ["paper"] }),
  p({ id: "p12", slug: "graph-notebook", name: "Graph Notebook 100 pages", departmentId: "d2", price: 4500, mrp: 4500, stock: 22, lowStockAt: 6, unit: "1 pc", tags: ["notebook", "graph"] }),
  p({ id: "p13", slug: "geometry-box", name: "Geometry Box", departmentId: "d2", price: 15000, mrp: 18000, stock: 9, lowStockAt: 4, unit: "1 set", tags: ["drawing"] }),
  p({ id: "p14", slug: "highlighter-set", name: "Highlighter Set (4 colours)", departmentId: "d2", price: 12000, mrp: 12000, stock: 18, lowStockAt: 5, unit: "4 pcs", tags: ["pen", "highlighter"] }),
  p({ id: "p15", slug: "lab-record-file", name: "Lab Record File", departmentId: "d2", price: 6000, mrp: 6000, stock: 30, lowStockAt: 10, unit: "1 pc", tags: ["file", "lab"] }),
  p({ id: "p16", slug: "drafter", name: "Mini Drafter", departmentId: "d2", price: 45000, mrp: 52000, stock: 3, lowStockAt: 3, unit: "1 pc", tags: ["drawing", "engineering graphics"] }),

  // ── Print (d1) — stock 9999 = service, never runs out
  p({ id: "p4", slug: "bw-print-a4", name: "B&W Print (A4, per page)", departmentId: "d1", price: 200, mrp: 200, stock: 9999, lowStockAt: 0, unit: "1 page", image: "/img/print-bw.webp", tags: ["print"] }),
  p({ id: "p5", slug: "spiral-binding", name: "Spiral Binding", departmentId: "d1", price: 3000, mrp: 3000, stock: 9999, lowStockAt: 0, unit: "1 report", image: "/img/binding.webp", tags: ["binding"] }),
  p({ id: "p17", slug: "colour-print-a4", name: "Colour Print (A4, per page)", departmentId: "d1", price: 1000, mrp: 1000, stock: 9999, lowStockAt: 0, unit: "1 page", tags: ["print", "colour"] }),
  p({ id: "p18", slug: "photocopy-a4", name: "Photocopy (A4, per page)", departmentId: "d1", price: 150, mrp: 150, stock: 9999, lowStockAt: 0, unit: "1 page", tags: ["xerox", "photocopy"] }),
  p({ id: "p19", slug: "lamination-a4", name: "Lamination (A4)", departmentId: "d1", price: 2500, mrp: 2500, stock: 9999, lowStockAt: 0, unit: "1 sheet", tags: ["lamination"] }),
  p({ id: "p20", slug: "staple-binding", name: "Staple Binding", departmentId: "d1", price: 500, mrp: 500, stock: 9999, lowStockAt: 0, unit: "1 set", tags: ["binding"] }),
  p({ id: "p21", slug: "passport-photos", name: "Passport Photos (8 pcs)", departmentId: "d1", price: 6000, mrp: 6000, stock: 9999, lowStockAt: 0, unit: "8 pcs", tags: ["photo"] }),
  p({ id: "p22", slug: "hard-binding", name: "Hard Binding (Project Report)", departmentId: "d1", price: 15000, mrp: 15000, stock: 9999, lowStockAt: 0, unit: "1 report", tags: ["binding", "project"] }),

  // ── Hostel Essentials (d3)
  p({ id: "p6", slug: "detergent-1kg", name: "Detergent Powder 1 kg", departmentId: "d3", price: 12000, mrp: 13500, stock: 0, lowStockAt: 5, unit: "1 kg", image: "/img/detergent.webp", tags: ["laundry"] }),
  p({ id: "p7", slug: "toothpaste-150g", name: "Toothpaste 150 g", departmentId: "d3", price: 9500, mrp: 9900, stock: 25, lowStockAt: 5, unit: "150 g", image: "/img/toothpaste.webp", tags: ["toiletries"] }),
  p({ id: "p8", slug: "maggi-pack-4", name: "Instant Noodles (Pack of 4)", departmentId: "d3", price: 5600, mrp: 5600, stock: 30, lowStockAt: 8, unit: "4 pcs", image: "/img/noodles.webp", tags: ["snacks"] }),
  p({ id: "p23", slug: "bath-soap-pack", name: "Bath Soap (Pack of 3)", departmentId: "d3", price: 11000, mrp: 12500, stock: 20, lowStockAt: 5, unit: "3 pcs", tags: ["toiletries", "soap"] }),
  p({ id: "p24", slug: "shampoo-180ml", name: "Shampoo 180 ml", departmentId: "d3", price: 14500, mrp: 15500, stock: 4, lowStockAt: 5, unit: "180 ml", tags: ["toiletries"] }),
  p({ id: "p25", slug: "mosquito-repellent", name: "Mosquito Repellent Refill", departmentId: "d3", price: 8500, mrp: 9000, stock: 16, lowStockAt: 5, unit: "1 pc", tags: ["room"] }),
  p({ id: "p26", slug: "biscuits-family-pack", name: "Cream Biscuits Family Pack", departmentId: "d3", price: 4000, mrp: 4000, stock: 35, lowStockAt: 10, unit: "300 g", tags: ["snacks"] }),
  p({ id: "p27", slug: "water-bottle-1l", name: "Steel Water Bottle 1 L", departmentId: "d3", price: 34900, mrp: 39900, stock: 8, lowStockAt: 3, unit: "1 pc", tags: ["bottle"] }),
  p({ id: "p28", slug: "extension-board", name: "Extension Board (4 sockets)", departmentId: "d3", price: 39900, mrp: 44900, stock: 7, lowStockAt: 3, unit: "1 pc", tags: ["electrical"] }),

  // ── Food (d4) — department is closed in the seed data
  p({ id: "p9", slug: "veg-sandwich", name: "Veg Grilled Sandwich", departmentId: "d4", price: 6000, mrp: 6000, stock: 50, lowStockAt: 0, unit: "1 plate", image: "/img/sandwich.webp", tags: ["meal"] }),
  p({ id: "p10", slug: "cold-coffee", name: "Cold Coffee", departmentId: "d4", price: 5000, mrp: 5000, stock: 50, lowStockAt: 0, unit: "300 ml", image: "/img/coffee.webp", tags: ["beverage"] }),
  p({ id: "p29", slug: "paneer-roll", name: "Paneer Roll", departmentId: "d4", price: 8000, mrp: 8000, stock: 40, lowStockAt: 0, unit: "1 pc", tags: ["meal", "roll"] }),
  p({ id: "p30", slug: "masala-maggi", name: "Masala Maggi", departmentId: "d4", price: 4000, mrp: 4000, stock: 60, lowStockAt: 0, unit: "1 plate", tags: ["meal", "noodles"] }),
  p({ id: "p31", slug: "veg-fried-rice", name: "Veg Fried Rice", departmentId: "d4", price: 9000, mrp: 9000, stock: 40, lowStockAt: 0, unit: "1 plate", tags: ["meal", "rice"] }),
  p({ id: "p32", slug: "chicken-momos", name: "Chicken Momos (8 pcs)", departmentId: "d4", price: 9000, mrp: 9000, stock: 30, lowStockAt: 0, unit: "8 pcs", tags: ["snacks", "momos"] }),
  p({ id: "p33", slug: "masala-chai", name: "Masala Chai", departmentId: "d4", price: 1500, mrp: 1500, stock: 100, lowStockAt: 0, unit: "150 ml", tags: ["beverage", "tea"] }),
  p({ id: "p34", slug: "french-fries", name: "French Fries", departmentId: "d4", price: 7000, mrp: 7000, stock: 40, lowStockAt: 0, unit: "1 plate", tags: ["snacks"] }),
  p({ id: "p35", slug: "lime-soda", name: "Fresh Lime Soda", departmentId: "d4", price: 4000, mrp: 4000, stock: 50, lowStockAt: 0, unit: "300 ml", tags: ["beverage"] }),
];
