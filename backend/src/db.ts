import { GridFSBucket, MongoClient, ObjectId, type Db } from "mongodb";
import type {
  AuditEntry, DayStat, Department, Order, PrintJob, Product, Settings, Staff, StockMovement, User,
} from "@bit/shared/types";

/** Documents use the app's string ids as `_id`, so API ids and Mongo ids are the same value. */
type Doc<T extends { id: string }> = Omit<T, "id"> & { _id: string };

/** Staff log in with an emailed code; there are no passwords. */
export type StaffDoc = Doc<Staff>;
/** `_id` is "staff:<email>" or "student:<email>". */
export interface OtpDoc { _id: string; codeHash: string; createdAt: Date; expiresAt: Date; attempts: number }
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
    counters: db.collection<{ _id: string; seq: number }>("counters"),
    printFiles: new GridFSBucket(db, { bucketName: "printFiles" }),
    /** Database size figures (dataSize, indexSize…) for the storage guard. */
    dbStats: () => db.stats(),
    printFileDocs: db.collection<{ _id: ObjectId; filename: string; length: number; uploadDate: Date; metadata: PrintFileMeta }>("printFiles.files"),
  };
}
export type Collections = ReturnType<typeof collections>;

export async function ensureIndexes(c: Collections) {
  await Promise.all([
    c.products.createIndex({ slug: 1 }, { unique: true }),
    c.products.createIndex({ departmentId: 1 }),
    c.orders.createIndex({ orderNo: 1 }, { unique: true }),
    c.orders.createIndex({ createdAt: -1 }),
    c.orders.createIndex({ status: 1 }),
    c.orders.createIndex({ groupId: 1 }),
    c.users.createIndex({ email: 1 }, { unique: true }),
    c.staff.createIndex({ email: 1 }, { unique: true }),
    c.stockMovements.createIndex({ productId: 1, at: -1 }),
    c.auditLog.createIndex({ at: -1 }),
    c.printJobs.createIndex({ createdAt: -1 }),
    c.otps.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    c.orders.createIndex({ userId: 1, createdAt: -1 }),
    c.printJobs.createIndex({ orderId: 1 }),
    c.printFileDocs.createIndex({ "metadata.userId": 1, uploadDate: -1 }),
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
