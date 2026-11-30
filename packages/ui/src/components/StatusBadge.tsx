import { ORDER_STATUS } from "@bit/shared/constants";
import type { OrderStatus } from "@bit/shared/types";
import { Badge, type BadgeTone } from "./Badge";

const toneOf: Record<OrderStatus, BadgeTone> = {
  payment_pending: "muted",
  placed: "info",
  accepted: "info",
  preparing: "warning",
  ready: "brand",
  out_for_delivery: "brand",
  delivered: "solid",
  cancelled: "danger",
};

export const StatusBadge = ({ status, className }: { status: OrderStatus; className?: string }) => (
  <Badge tone={toneOf[status]} className={className}>{ORDER_STATUS[status].label}</Badge>
);
