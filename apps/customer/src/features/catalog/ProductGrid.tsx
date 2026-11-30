import type { Department, Product } from "@bit/shared/types";
import { SkeletonCard } from "@bit/ui";
import { ProductCard } from "./ProductCard";

/** 2 columns on phones → 3 tablet → 4 laptop → 5 wide screens. */
export const GRID = "grid grid-cols-2 gap-3 sm:grid-cols-3 md:gap-4 lg:grid-cols-4 xl:grid-cols-5";

export const ProductGrid = ({ products, deptMap }: { products: Product[]; deptMap: Record<string, Department> }) => (
  <div className={GRID}>
    {products.map(p => <ProductCard key={p.id} product={p} dept={deptMap[p.departmentId]} />)}
  </div>
);

export const ProductGridSkeleton = ({ count = 6 }: { count?: number }) => (
  <div className={GRID}>{Array.from({ length: count }, (_, i) => <SkeletonCard key={i} />)}</div>
);
