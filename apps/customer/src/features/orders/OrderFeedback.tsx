import { useState } from "react";
import { Star } from "lucide-react";
import type { Order } from "@bit/shared";
import { Button, Card, Textarea, cn } from "@bit/ui";
import { useSendFeedback } from "../../hooks/useOrders";

const WORDS = ["", "Bad", "Not great", "Okay", "Good", "Loved it"];

export function Stars({ value, onChange, size = "size-8" }: { value: number; onChange?: (n: number) => void; size?: string }) {
  return (
    <div className="flex gap-1" role={onChange ? "radiogroup" : "img"} aria-label={onChange ? "Rating" : `${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map(n => {
        const icon = <Star className={cn(size, n <= value ? "fill-accent text-warning" : "text-line")} strokeWidth={1.5} />;
        return onChange
          ? <button key={n} type="button" role="radio" aria-checked={n === value} aria-label={`${n} star${n > 1 ? "s" : ""}`} onClick={() => onChange(n)} className="rounded-md p-0.5 hover:scale-110 transition-transform">{icon}</button>
          : <span key={n}>{icon}</span>;
      })}
    </div>
  );
}

/** Rate a delivered order once. After that, shows what the student said. */
export function OrderFeedback({ order }: { order: Order }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const send = useSendFeedback();

  if (order.feedback) {
    return (
      <Card className="flex flex-col gap-2">
        <h2 className="text-base font-bold">Your rating</h2>
        <Stars value={order.feedback.rating} size="size-6" />
        {order.feedback.comment && <p className="text-sm text-muted">“{order.feedback.comment}”</p>}
      </Card>
    );
  }
  return (
    <Card className="flex flex-col gap-3">
      <div>
        <h2 className="text-base font-bold">How was this order?</h2>
        <p className="text-xs text-muted">Your rating helps the shop get better.</p>
      </div>
      <div className="flex items-center gap-3">
        <Stars value={rating} onChange={setRating} />
        {rating > 0 && <span className="text-sm font-semibold text-brand-dark">{WORDS[rating]}</span>}
      </div>
      {rating > 0 && (
        <>
          <Textarea placeholder="Anything to add? (optional)" maxLength={1000} value={comment} onChange={e => setComment(e.target.value)} aria-label="Comment" />
          <Button className="self-start" loading={send.isPending}
            onClick={() => send.mutate({ orderId: order.id, rating, message: comment.trim() })}>Submit rating</Button>
        </>
      )}
    </Card>
  );
}
