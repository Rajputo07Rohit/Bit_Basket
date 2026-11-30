import { fakerEN_IN as faker } from "@faker-js/faker";
import type { DayStat, DeptSlug } from "../types";

faker.seed(7);

const DEPTS: DeptSlug[] = ["print", "stationery", "hostel", "food"];
const ranges: Record<DeptSlug, [number, number]> = {
  print: [8, 25], stationery: [10, 30], hostel: [15, 40], food: [20, 60],
};
const aov: Record<DeptSlug, number> = { print: 9000, stationery: 14000, hostel: 18000, food: 12000 };

/** 7 days of revenue (paise) and order counts per department, ending yesterday (17 Nov 2026). */
export const stats: DayStat[] = Array.from({ length: 7 }, (_, i) => {
  const d = new Date("2026-11-11T00:00:00+05:30");
  d.setDate(d.getDate() + i);
  const byDept = Object.fromEntries(DEPTS.map(slug => {
    const orders = faker.number.int({ min: ranges[slug][0], max: ranges[slug][1] });
    const revenue = orders * Math.round(aov[slug] * faker.number.float({ min: 0.8, max: 1.2 }));
    return [slug, { orders, revenue }];
  })) as DayStat["byDept"];
  return { date: d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }), byDept };
});
