/**
 * Product photos on Cloudinary are stored at full quality. These helpers ask Cloudinary for a
 * copy sized for the screen, in the best format the browser supports (AVIF/WebP) at
 * automatic quality, so phones download ~30–80 KB instead of the multi-MB original.
 * Other URLs (e.g. /img/… files) are returned unchanged.
 */
const UPLOAD = "/image/upload/";

export const isCloudinary = (src: string) => src.includes("res.cloudinary.com") && src.includes(UPLOAD);

export function photoUrl(src: string, width: number) {
  if (!isCloudinary(src)) return src;
  return src.replace(UPLOAD, `${UPLOAD}f_auto,q_auto,c_limit,w_${width}/`);
}

/** `srcSet` for 1x and 2x screens, or undefined for non-Cloudinary images. */
export const photoSrcSet = (src: string, width: number) =>
  isCloudinary(src) ? `${photoUrl(src, width)} 1x, ${photoUrl(src, width * 2)} 2x` : undefined;

/** Largest photo admins can upload (Cloudinary's free plan limit is 10 MB per image). */
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
