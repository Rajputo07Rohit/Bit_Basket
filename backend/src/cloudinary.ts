/**
 * Product photos live on Cloudinary, not in MongoDB (the free database is only 512 MB).
 * The admin's browser uploads the photo straight to Cloudinary; this server only signs the
 * upload so the API secret never leaves it. The product then stores the photo's URL.
 */
import { createHash } from "node:crypto";

export interface CloudinaryConfig { cloudName: string; apiKey: string; apiSecret: string }

export const PRODUCT_FOLDER = "bitbasket/products";
/** Applied on upload: keeps full quality but caps very large phone photos at 2000 px. */
export const UPLOAD_TRANSFORMATION = "c_limit,w_2000,h_2000";

/** Reads `cloudinary://<api key>:<api secret>@<cloud name>` (Cloudinary dashboard → API environment variable). */
export function parseCloudinaryUrl(url: string | undefined): CloudinaryConfig | undefined {
  const m = url?.trim().match(/^cloudinary:\/\/([^:]+):([^@]+)@(.+)$/);
  return m ? { apiKey: m[1], apiSecret: m[2], cloudName: m[3] } : undefined;
}

/** Signature for Cloudinary's upload API: sorted params, then the secret, SHA-1. */
export function signUpload(cfg: CloudinaryConfig, now = Date.now()) {
  const params = { folder: PRODUCT_FOLDER, timestamp: Math.floor(now / 1000), transformation: UPLOAD_TRANSFORMATION };
  const toSign = Object.entries(params).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join("&");
  const signature = createHash("sha1").update(toSign + cfg.apiSecret).digest("hex");
  return { cloudName: cfg.cloudName, apiKey: cfg.apiKey, signature, ...params };
}
