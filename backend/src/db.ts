import { GridFSBucket, MongoClient, ObjectId, type Db } from "mongodb";
import type {
  AuditEntry, DayStat, Department, Feedback, Order, PrintJob, Product, Settings, Staff, StockMovement, User,
} from "@bit/shared/types";

/** Documents use the app's string ids as `_id`, so API ids and Mongo ids are the same value. */
type Doc<T extends { id: string }> = Omit<T, "id"> & { _id: string };

/** Staff log in with email and password (bcrypt hash; never sent to the browser). */
export type StaffDoc = Omit<Doc<Staff>, "hasPassword"> & {
  passwordHash?: string;
  /** Wrong passwords in a row; 5 locks the account for 15 minutes. */
  loginFails?: number; lockedUntil?: Date;
  /** Tokens issued before this stop working (set when the password changes). */
  passwordChangedAt?: Date;
};
/** A student's SMS login code. `_id` is "student:<phone>". Sent by SMS: 2Factor's sessionId; otherwise our own codeHash. */
export interface OtpDoc { _id: string; codeHash?: string; sessionId?: string; createdAt: Date; expiresAt: Date; attempts: number }
/** How many codes a number was sent this hour (removed by a TTL index when the hour is up). */
export interface OtpLimitDoc { _id: string; count: number; expiresAt: Date }
/** Metadata on uploaded print PDFs (GridFS bucket "printFiles"). */
export interface PrintFileMeta {
  userId: string; pages: number; contentType: string; jobId?: string;
  /** "gzip" when the stored bytes are compressed (see printFiles.ts). */
  encoding?: "gzip";
  /** Original PDF size in bytes (files from before compression don't have it). */
  size?: number;
}

export function collections(db: Db) {
  return {
    departments: db.collection<Doc<Department>>("departments"),
    products: db.collection<Doc<Product>>("products"),
    orders: db.collection<Doc<Order>>("orders"),
    users: db.collection<Doc<User>>("users"),
    staff: db.collection<StaffDoc>("staff"),
    printJobs: db.collection<Doc<PrintJob>>("printJobs"),
    stockMovements: db.collection<Doc<StockMovement>>("stockMovements"),
    auditLog: db.collection<Doc<AuditEntry>>("auditLog"),
    dailyStats: db.collection<{ _id: string; byDept: DayStat["byDept"] }>("dailyStats"),
    settings: db.collection<Settings & { _id: string }>("settings"),
    otps: db.collection<OtpDoc>("otps"),
    otpLimits: db.collection<OtpLimitDoc>("otpLimits"),
    counters: db.collection<{ _id: string; seq: number }>("counters"),
    feedback: db.collection<Doc<Omit<Feedback, "customer">>>("feedback"),
    printFiles: new GridFSBucket(db, { bucketName: "printFiles" }),
    /** Database size figures (dataSize, indexSize…) for the storage guard. */
    dbStats: () => db.stats(),
    printFileDocs: db.collection<{ _id: ObjectId; filename: string; length: number; uploadDate: Date; metadata: PrintFileMeta }>("printFiles.files"),
  };
}
export type Collections = ReturnType<typeof collections>;

export async function ensureIndexes(c: Collections) {
  // Email used to be every student's unique login; now it's optional. Swap the old index for one
  // that ignores accounts without an email.
  const old = (await c.users.indexes().catch(() => [])).find(i => i.name === "email_1" && !i.partialFilterExpression);
  if (old) await c.users.dropIndex("email_1");
  await c.users.createIndex({ email: 1 }, { unique: true, partialFilterExpression: { email: { $type: "string" } } });
  await Promise.all([
    c.products.createIndex({ slug: 1 }, { unique: true }),
    c.products.createIndex({ departmentId: 1 }),
    c.orders.createIndex({ orderNo: 1 }, { unique: true }),
    c.orders.createIndex({ createdAt: -1 }),
    c.orders.createIndex({ status: 1 }),
    // Live board, new-order bell and delivery lists: filter by status, newest first.
    c.orders.createIndex({ status: 1, createdAt: -1 }),
    c.orders.createIndex({ groupId: 1 }),
    // Students log in by phone. Older accounts also have an email; new ones don't.
    c.users.createIndex({ phone: 1 }),
    c.staff.createIndex({ email: 1 }, { unique: true }),
    c.stockMovements.createIndex({ productId: 1, at: -1 }),
    c.auditLog.createIndex({ at: -1 }),
    c.printJobs.createIndex({ createdAt: -1 }),
    c.otps.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    c.otpLimits.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    c.orders.createIndex({ userId: 1, createdAt: -1 }),
    c.printJobs.createIndex({ orderId: 1 }),
    c.printFileDocs.createIndex({ "metadata.userId": 1, uploadDate: -1 }),
    c.feedback.createIndex({ at: -1 }),
    // One rating per order.
    c.feedback.createIndex({ orderId: 1 }, { unique: true, partialFilterExpression: { orderId: { $type: "string" } } }),
  ]);
}

export async function connect(uri: string, dbName: string) {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10_000 });
  await client.connect();
  return { client, db: client.db(dbName) };
}

/** `{ _id, ...rest }` → `{ id, ...rest }` for API responses. */
export const out = <T extends { _id: string }>(doc: T) => {
  const { _id, ...rest } = doc;
  return { id: _id, ...rest } as Omit<T, "_id"> & { id: string };
};

export const newId = (prefix: string) => `${prefix}${new ObjectId().toHexString()}`;
