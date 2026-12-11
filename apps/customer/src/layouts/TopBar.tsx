/** Thin strip with the tagline at the very top of every page. */
export function TopBar() {
  return (
    <p className="bg-[#14532d] px-4 py-1 text-center text-[11px] leading-4 text-white">
      <span className="font-bold tracking-wide">Get BitBasket</span>
      <span aria-hidden className="mx-1.5 opacity-60">·</span>
      <span>Your Campus. Your Basket!</span>
    </p>
  );
}
