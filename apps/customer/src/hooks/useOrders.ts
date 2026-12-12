import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, type CreateOrderInput, type FeedbackInput, type Order, type OrderStatus } from "@bit/shared";
import { openCashfree } from "../features/checkout/cashfree";
import { useAuth } from "../features/auth/authStore";
import { useCart } from "../features/cart/cartStore";

export const useMyOrders = () => {
  const userId = useAuth(s => s.user?.id ?? "");
  return useQuery({ queryKey: ["orders", "mine", userId], queryFn: () => api.getMyOrders(userId), enabled: !!userId });
};

/**
 * Polls every 15 s while the tracking screen is open (and visible); stops once the order is
 * finished. Order steps take minutes, so faster polling only adds server load.
 */
export const useOrder = (id: string) =>
  useQuery({
    queryKey: ["orders", id], queryFn: () => api.getOrder(id),
    refetchInterval: q => (q.state.data && ["delivered", "cancelled"].includes(q.state.data.status) ? false : 15_000),
  });

export const useOrderGroup = (groupId: string) =>
  useQuery({
    queryKey: ["orders", "group", groupId], queryFn: () => api.getOrderGroup(groupId),
    // While a payment is open, keep looking: UPI approvals can land a little late.
    refetchInterval: q => (q.state.data?.some(o => o.status === "payment_pending") ? 5000 : false),
  });

export const useCreateOrder = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateOrderInput) => api.createOrder(input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["products"] }); // stock changed
    },
  });
};

/** Opens the payment. With Cashfree this leaves for their page and never resolves. */
export const useStartPayment = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ groupId, fail }: { groupId: string; fail?: boolean }) => {
      const session = await api.startPayment(groupId);
      if (session.kind === "cashfree") return openCashfree(session);
      const orders = await api.confirmPayment(groupId, { fail });
      qc.setQueryData(["orders", "group", groupId], orders);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["orders"] }),
  });
};

/** Asks the server whether the payment has arrived. */
export const useConfirmPayment = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (groupId: string) => {
      const orders = await api.confirmPayment(groupId);
      qc.setQueryData(["orders", "group", groupId], orders);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["orders"] }),
  });
};

export const useUpdateStatus = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: OrderStatus }) => api.updateOrderStatus(id, status),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["orders"] }),
  });
};

export const useCancelOrder = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.cancelOrder(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["products"] });
      toast.success("Order cancelled");
    },
    onError: (e: Error) => toast.error(e.message),
  });
};

/** Puts a past order's items back in the cart at today's prices. Print jobs are skipped. */
export const useReorder = () => {
  const add = useCart(s => s.add);
  return useMutation({
    mutationFn: async (order: Order) => {
      const products = await api.getProducts();
      let added = 0, missing = 0;
      for (const item of order.items) {
        const p = products.find(x => x.id === item.productId);
        if (!p || p.stock <= 0) { missing++; continue; }
        for (let i = 0; i < Math.min(item.qty, p.stock); i++) {
          add({ productId: p.id, name: p.name, price: p.price, deptId: p.departmentId, slug: p.slug });
        }
        added++;
      }
      return { added, missing };
    },
    onSuccess: ({ added, missing }) => {
      if (!added) toast.error("These items aren't available right now");
      else toast.success(`Added ${added} item${added > 1 ? "s" : ""} to cart${missing ? ` · ${missing} unavailable` : ""}`);
    },
    onError: (e: Error) => toast.error(e.message),
  });
};

/** Rate a delivered order (orderId + stars) or send general feedback (message only). */
export const useSendFeedback = () => {
  const qc = useQueryClient();
  const userId = useAuth(s => s.user?.id ?? "");
  return useMutation({
    mutationFn: (input: FeedbackInput) => api.sendFeedback({ ...input, userId }),
    onSuccess: (_f, input) => {
      if (input.orderId) qc.invalidateQueries({ queryKey: ["orders"] });
      toast.success("Thanks for your feedback!");
    },
    onError: (e: Error) => toast.error(e.message),
  });
};
