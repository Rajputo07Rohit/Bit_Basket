import { Home, PenTool, Printer, ShoppingBag, UtensilsCrossed, type LucideProps } from "lucide-react";

const icons = { Printer, PenTool, Home, UtensilsCrossed };

/** Department.icon holds a lucide icon name; unknown names fall back to a bag. */
export const DeptIcon = ({ name, ...props }: { name: string } & LucideProps) => {
  const Icon = icons[name as keyof typeof icons] ?? ShoppingBag;
  return <Icon aria-hidden {...props} />;
};
