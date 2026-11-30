import { WifiOff } from "lucide-react";
import { Button } from "./Button";
import { EmptyState } from "./EmptyState";

/** Standard "Couldn't load … + Retry" block for failed queries. */
export const ErrorState = ({ title = "Something went wrong", error, onRetry, retrying }: {
  title?: string; error?: unknown; onRetry?: () => void; retrying?: boolean;
}) => (
  <EmptyState tone="danger" icon={WifiOff} title={title}
    message={error instanceof Error ? error.message : "Please check your connection and try again."}
    action={onRetry && <Button variant="outline" onClick={onRetry} loading={retrying}>Retry</Button>} />
);
