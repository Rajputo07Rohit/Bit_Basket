import type { ReactNode } from "react";
import { Button } from "./Button";
import { Dialog } from "./Dialog";

export interface ConfirmDialogProps {
  open: boolean; onOpenChange: (open: boolean) => void;
  title: string; message?: ReactNode; confirmLabel?: string;
  danger?: boolean; loading?: boolean; onConfirm: () => void;
}

export const ConfirmDialog = ({ open, onOpenChange, title, message, confirmLabel = "Confirm", danger, loading, onConfirm }: ConfirmDialogProps) => (
  <Dialog open={open} onOpenChange={onOpenChange} title={title} description={message}
    footer={<>
      <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>Go back</Button>
      <Button variant={danger ? "danger" : "primary"} onClick={onConfirm} loading={loading}>{confirmLabel}</Button>
    </>} />
);
