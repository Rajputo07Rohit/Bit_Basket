import { isRouteErrorResponse, Link, useRouteError } from "react-router-dom";
import { TriangleAlert } from "lucide-react";
import { EmptyState, buttonClass } from "@bit/ui";

export function RouteError() {
  const err = useRouteError();
  const message = isRouteErrorResponse(err) ? err.statusText : err instanceof Error ? err.message : "Unknown error";
  return (
    <div className="mx-auto max-w-md pt-20">
      <EmptyState tone="danger" icon={TriangleAlert} title="Something broke" message={message}
        action={<Link to="/" className={buttonClass()} reloadDocument>Go home</Link>} />
    </div>
  );
}
