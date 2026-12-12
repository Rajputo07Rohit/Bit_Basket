import type { AuditEntry, Feedback, Settings, StockMovement } from "../types";
import { COD_LIMIT, DEFAULT_ETA_MINUTES, DEFAULT_RUSH_EXTRA_MINUTES, DELIVERY_FEE, MIN_ORDER } from "../constants";
import { departments } from "./departments";
import { products } from "./products";
import { orders } from "./orders";
import { users } from "./users";
import { staff } from "./staff";
import { printJobs } from "./printJobs";

const KEY = "bitbasket-mockdb-v1";

const settings: Settings = {
  deliveryFee: DELIVERY_FEE, minOrder: MIN_ORDER, codLimit: COD_LIMIT,
  announcement: "", etaMinutes: DEFAULT_ETA_MINUTES,
  storeMode: "open", rushExtraMinutes: DEFAULT_RUSH_EXTRA_MINUTES,
};

const seed = {
  departments, products, orders, users, staff, printJobs, settings,
  stockMovements: [] as StockMovement[],
  auditLog: [] as AuditEntry[],
  feedback: [] as Feedback[],
};
export type MockDb = typeof seed;

function load(): MockDb {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? "") as Partial<MockDb>;
    // Merge so collections added after the data was saved still get seeded.
    const merged = { ...structuredClone(seed), ...stored };
    merged.settings = { ...seed.settings, ...stored.settings };
    return merged;
  } catch {
    return structuredClone(seed);
  }
}

export const db = load();

export const save = () => {
  try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* quota / private mode */ }
};

export const resetDb = () => {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  location.reload();
};

/** Who is making changes, for the audit log. The admin app sets this after login. */
let actor = "system";
export const setActor = (name: string) => { actor = name; };

export const audit = (action: string, entity: string, before?: unknown, after?: unknown) => {
  db.auditLog.unshift({
    id: `a${Date.now()}${Math.random().toString(36).slice(2, 6)}`,
    at: new Date().toISOString(), who: actor, action, entity, before, after,
  });
  db.auditLog.length = Math.min(db.auditLog.length, 500);
};
