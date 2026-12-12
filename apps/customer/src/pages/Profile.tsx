import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { LogOut, RotateCcw, HelpCircle, ChevronRight, Pencil, MessageSquareHeart } from "lucide-react";
import { resetDb, USE_MOCK } from "@bit/shared";
import { Button, Card, Dialog, Textarea, ThemeToggle } from "@bit/ui";
import { useSendFeedback } from "../hooks/useOrders";
import { useAuth } from "../features/auth/authStore";
import { useCart } from "../features/cart/cartStore";

export default function Profile() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const clearCart = useCart(s => s.clear);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  if (!user) return null;

  const rows: [string, string][] = [
    ["Roll no.", user.rollNo], ["Address", `${user.hostel} · Room ${user.room}`],
  ];

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4">
      <div className="flex items-center gap-4 rounded-card bg-linear-to-br from-brand-light to-brand-dark p-5 text-white shadow-float">
        <span className="grid size-14 place-items-center rounded-full bg-white/20 font-display text-2xl font-extrabold ring-2 ring-white/40">{user.name.charAt(0)}</span>
        <div className="min-w-0">
          <h1 className="truncate text-xl font-extrabold">{user.name}</h1>
          <p className="truncate text-sm tabular-nums opacity-90">+91 {user.phone}</p>
        </div>
      </div>
      <Card>
        <dl className="divide-y divide-line">
          {rows.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
              <dt className="text-muted">{k}</dt><dd className="truncate text-right font-medium">{v}</dd>
            </div>
          ))}
        </dl>
        <Link to="/profile/setup" className="mt-3 flex items-center gap-1 text-xs font-semibold text-brand"><Pencil className="size-3.5" /> Edit details</Link>
      </Card>
      <Card className="flex items-center justify-between gap-3">
        <span className="font-medium">Appearance</span>
        <ThemeToggle />
      </Card>


      <Card className="divide-y divide-line p-0">
        <button type="button" onClick={() => setFeedbackOpen(true)} className="flex w-full items-center gap-3 px-3 py-3 text-left">
          <MessageSquareHeart className="size-5 text-muted" /> <span className="flex-1">Send feedback</span><ChevronRight className="size-4 text-muted" />
        </button>
        <Link to="/help" className="flex items-center gap-3 px-3 py-3"><HelpCircle className="size-5 text-muted" /> <span className="flex-1">Help & support</span><ChevronRight className="size-4 text-muted" /></Link>
      </Card>
      {feedbackOpen && <FeedbackDialog onClose={() => setFeedbackOpen(false)} />}

      <Button variant="outline" onClick={() => { logout(); clearCart(); navigate("/login", { replace: true }); }}>
        <LogOut className="size-4" /> Log out
      </Button>

      {USE_MOCK && (
        <Button variant="ghost" className="text-danger" onClick={() => { clearCart(); resetDb(); }}>
          <RotateCcw className="size-4" /> Reset demo data
        </Button>
      )}
    </div>
  );
}

/** General feedback about the shop (orders are rated from their own page). */
function FeedbackDialog({ onClose }: { onClose: () => void }) {
  const [message, setMessage] = useState("");
  const send = useSendFeedback();
  return (
    <Dialog open onOpenChange={o => !o && onClose()} title="Send feedback"
      description="Ideas, missing products, problems: tell us anything. The BitBasket team reads every message."
      footer={<>
        <Button variant="outline" onClick={onClose} disabled={send.isPending}>Cancel</Button>
        <Button loading={send.isPending} disabled={message.trim().length < 3}
          onClick={() => send.mutate({ message: message.trim() }, { onSuccess: onClose })}>Send</Button>
      </>}>
      <Textarea autoFocus rows={5} maxLength={1000} value={message} onChange={e => setMessage(e.target.value)}
        placeholder="e.g. Please stock A4 spiral notebooks" aria-label="Your feedback" hint={`${message.length}/1000`} />
    </Dialog>
  );
}
