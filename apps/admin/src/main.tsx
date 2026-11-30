import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "react-router-dom";
import { Toaster, type ToasterProps } from "sonner";
import { useTheme } from "@bit/ui";
import { router } from "./router";
import "./index.css";

/** Toasts follow the app theme. */
function AppToaster(props: ToasterProps) {
  const { resolved } = useTheme();
  return <Toaster theme={resolved} {...props} />;
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 30_000, refetchOnWindowFocus: false },
  },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <AppToaster position="bottom-right" richColors closeButton />
    </QueryClientProvider>
  </StrictMode>,
);
