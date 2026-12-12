/**
 * Student print PDFs live in GridFS (bucket "printFiles"). The free MongoDB plan only has
 * 512 MB, so files are gzip-compressed when that helps, deleted as soon as they aren't
 * needed, and new uploads pause before the database fills up.
 */
import { promisify } from "node:util";
import { createGunzip, gzip } from "node:zlib";
import type { Readable } from "node:stream";
import { ObjectId } from "mongodb";
import type { StorageCleanup, StorageGroup, StorageReport } from "@bit/shared/types";
import type { Collections, PrintFileMeta } from "./db";

const gzipAsync = promisify(gzip);

/** Uploads not turned into an order within this long are deleted (abandoned carts). */
export const UNORDERED_TTL_MS = 2 * 60 * 60_000;
/** Each student keeps at most this many uploads that aren't in an order yet; the oldest goes first. */
export const MAX_UNORDERED_PER_STUDENT = 6;
/** Free plan size. Set STORAGE_LIMIT_MB on a bigger plan. */
export const DEFAULT_STORAGE_LIMIT_MB = 512;
/** Admins get a warning at this share of the limit: 450 MB on the free 512 MB plan. */
const ALERT_AT = 450 / 512;
/**
 * Uploads pause at this share of the limit (about 481 MB of 512), leaving room for orders and
 * logins. It sits above the warning so admins have time to free space first.
 */
const PAUSE_AT = 0.94;

const MB = 1024 * 1024;
const FINISHED = ["delivered", "cancelled"];

/** Database size as the free plan counts it: data plus indexes. */
export async function usedBytes(c: Collections) {
  const s = await c.dbStats();
  return Number(s.dataSize ?? 0) + Number(s.indexSize ?? 0);
}

export const storageLimits = (limitMb = DEFAULT_STORAGE_LIMIT_MB) =>
  ({ limitBytes: limitMb * MB, pauseUploadsAtBytes: Math.floor(limitMb * MB * PAUSE_AT), alertAtBytes: Math.floor(limitMb * MB * ALERT_AT) });

/** Whether an upload of `incoming` bytes would push the database past the pause line. */
export async function uploadsPaused(c: Collections, incoming: number, limitMb?: number) {
  return (await usedBytes(c)) + incoming > storageLimits(limitMb).pauseUploadsAtBytes;
}

/**
 * Stores a PDF (or a passport photo JPEG), gzip-compressed if that saves at least 5%. Most PDFs
 * are already compressed inside, so the saving is often small; PDFs made from Word or slides
 * shrink more. JPEGs never shrink, so they're stored as they are.
 */
export async function savePrintFile(c: Collections, userId: string, fileName: string, body: Buffer, pages: number,
  contentType: "application/pdf" | "image/jpeg" = "application/pdf") {
  const zipped = contentType === "application/pdf" ? await gzipAsync(body, { level: 6 }) : body;
  const useZip = zipped.length < body.length * 0.95;
  const metadata: PrintFileMeta = { userId, pages, contentType, size: body.length, ...(useZip ? { encoding: "gzip" as const } : {}) };
  const upload = c.printFiles.openUploadStream(fileName, { metadata });
  await new Promise<void>((resolve, reject) => upload.on("finish", () => resolve()).on("error", reject).end(useZip ? zipped : body));
  await trimUnordered(c, userId);
  return { fileId: upload.id.toString(), storedBytes: useZip ? zipped.length : body.length };
}

/** The original PDF bytes, decompressed if needed, plus its original size. */
export function readPrintFile(c: Collections, file: { _id: ObjectId; length: number; metadata: PrintFileMeta }): { stream: Readable; size: number } {
  const raw = c.printFiles.openDownloadStream(file._id);
  if (file.metadata.encoding !== "gzip") return { stream: raw, size: file.length };
  const gunzip = createGunzip();
  raw.on("error", e => gunzip.destroy(e));
  return { stream: raw.pipe(gunzip), size: file.metadata.size ?? file.length };
}

/** Keeps only the student's newest few unordered uploads. */
async function trimUnordered(c: Collections, userId: string) {
  const extra = await c.printFileDocs
    .find({ "metadata.userId": userId, "metadata.jobId": { $exists: false } }, { projection: { _id: 1 } })
    .sort({ uploadDate: -1 }).skip(MAX_UNORDERED_PER_STUDENT).toArray();
  await deleteFiles(c, extra.map(f => f._id));
}

async function deleteFiles(c: Collections, ids: ObjectId[]) {
  let deleted = 0;
  for (const id of ids) {
    try { await c.printFiles.delete(id); deleted++; } catch { /* already gone */ }
  }
  return deleted;
}

/** Deletes uploads that never became an order. Runs on a timer. */
export async function sweepUnorderedFiles(c: Collections, now = Date.now()) {
  const old = await c.printFileDocs
    .find({ "metadata.jobId": { $exists: false }, uploadDate: { $lt: new Date(now - UNORDERED_TTL_MS) } }, { projection: { _id: 1 } })
    .toArray();
  return deleteFiles(c, old.map(f => f._id));
}

/** Every stored file with the group it belongs to. */
async function classifyFiles(c: Collections) {
  const files = await c.printFileDocs.find({}, { projection: { length: 1, uploadDate: 1, metadata: 1 } }).toArray();
  const jobIds = files.map(f => f.metadata?.jobId).filter((x): x is string => !!x);
  const jobs = await c.printJobs.find({ _id: { $in: jobIds } }, { projection: { status: 1, orderId: 1 } }).toArray();
  const orders = await c.orders.find({ _id: { $in: jobs.map(j => j.orderId) } }, { projection: { status: 1 } }).toArray();
  const jobById = new Map(jobs.map(j => [j._id, j]));
  const orderStatus = new Map(orders.map(o => [o._id, o.status]));
  return files.map(f => {
    let group: StorageGroup;
    const job = f.metadata?.jobId ? jobById.get(f.metadata.jobId) : undefined;
    if (!f.metadata?.jobId) group = "unordered";
    else if (!job || FINISHED.includes(orderStatus.get(job.orderId) ?? "delivered")) group = "finished";
    else group = job.status === "printed" ? "printed" : "queued";
    return { ...f, group };
  });
}

/**
 * Files safe to delete: from delivered or cancelled orders, already printed, or uploads
 * that were never ordered and are older than the cart window.
 */
const isRemovable = (f: { group: StorageGroup; uploadDate: Date }, now: number) =>
  f.group === "finished" || f.group === "printed" || (f.group === "unordered" && f.uploadDate.getTime() < now - UNORDERED_TTL_MS);

export async function storageReport(c: Collections, limitMb?: number, now = Date.now()): Promise<StorageReport> {
  const files = await classifyFiles(c);
  const groups = Object.fromEntries((["unordered", "queued", "printed", "finished"] as const).map(g => [g, { count: 0, bytes: 0 }])) as StorageReport["printFiles"]["groups"];
  const removable = { count: 0, bytes: 0 };
  let storedBytes = 0, originalBytes = 0;
  for (const f of files) {
    groups[f.group].count++; groups[f.group].bytes += f.length;
    storedBytes += f.length; originalBytes += f.metadata?.size ?? f.length;
    if (isRemovable(f, now)) { removable.count++; removable.bytes += f.length; }
  }
  return { usedBytes: await usedBytes(c), ...storageLimits(limitMb), printFiles: { count: files.length, storedBytes, originalBytes, groups }, removable };
}

export async function cleanupPrintFiles(c: Collections, now = Date.now()): Promise<StorageCleanup> {
  const doomed = (await classifyFiles(c)).filter(f => isRemovable(f, now));
  const deleted = await deleteFiles(c, doomed.map(f => f._id));
  return { deleted, freedBytes: doomed.reduce((t, f) => t + f.length, 0) };
}
