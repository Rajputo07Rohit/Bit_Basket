import { useState } from "react";
import { productEmoji, type DeptSlug } from "@bit/shared";
import { cn } from "@bit/ui";

const tint: Record<DeptSlug, string> = {
  print: "bg-print/8", stationery: "bg-stationery/8", hostel: "bg-hostel/8", food: "bg-food/8",
};

/** Product photo; until real images exist in public/img it shows a friendly emoji on a soft tint. */
export function ProductImage({ src, alt, slug, dept, className, size = "md" }: {
  src: string; alt: string; slug: string; dept?: DeptSlug; className?: string; size?: "md" | "lg";
}) {
  const [failed, setFailed] = useState(!src);
  if (failed) {
    return (
      <div role="img" aria-label={alt}
        className={cn("grid aspect-square w-full place-items-center rounded-xl", tint[dept ?? "stationery"], className)}>
        <span className={cn("drop-shadow-sm select-none", size === "lg" ? "text-8xl" : "text-5xl md:text-6xl")}>{productEmoji(slug, dept)}</span>
      </div>
    );
  }
  return <img src={src} alt={alt} loading="lazy" onError={() => setFailed(true)}
    className={cn("aspect-square w-full rounded-xl bg-surface object-contain", className)} />;
}
