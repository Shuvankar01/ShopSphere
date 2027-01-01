import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { CheckCircle2, PackageCheck, RotateCcw, Truck, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { adminReturnsApi } from "@/lib/api/returns";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { resolveImageUrl } from "@/lib/media";
import type { ReturnRequest } from "@/lib/types";

export const Route = createFileRoute("/control-center/returns")({
  component: AdminReturns,
});

const label = (s: string) => s.replace(/_/g, " ");

const statusColor: Record<string, string> = {
  requested: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  approved: "bg-blue-500/15 text-blue-700 dark:text-blue-300",
  picked_up: "bg-purple-500/15 text-purple-700 dark:text-purple-300",
  received: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300",
  completed: "bg-accent/15 text-accent-foreground",
  rejected: "bg-destructive/15 text-destructive",
  cancelled: "bg-muted text-muted-foreground",
};

const FILTERS = [
  { value: "all", label: "All returns" },
  { value: "requested", label: "Awaiting review" },
  { value: "approved", label: "Approved" },
  { value: "picked_up", label: "Picked up" },
  { value: "received", label: "Received" },
  { value: "completed", label: "Completed" },
  { value: "rejected", label: "Rejected" },
] as const;

function AdminReturns() {
  const queryClient = useQueryClient();
  const returns = useQuery({ queryKey: ["admin-returns"], queryFn: () => adminReturnsApi.list() });
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["value"]>("requested");
  const [rejecting, setRejecting] = useState<ReturnRequest | null>(null);
  const [rejectNote, setRejectNote] = useState("");

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["admin-returns"] });
    queryClient.invalidateQueries({ queryKey: ["admin-orders"] });
    queryClient.invalidateQueries({ queryKey: ["notifications"] });
  };

  const onChange = (message: string) => ({
    onSuccess: () => {
      toast.success(message);
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message || "Action failed"),
  });

  const approve = useMutation({
    mutationFn: (id: string) => adminReturnsApi.approve(id),
    ...onChange("Return approved"),
  });
  const reject = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) =>
      adminReturnsApi.reject(id, reason),
    onSuccess: () => {
      toast.success("Return rejected");
      setRejecting(null);
      setRejectNote("");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message || "Action failed"),
  });
  const pickup = useMutation({
    mutationFn: (id: string) => adminReturnsApi.pickup(id),
    ...onChange("Marked picked up (demo)"),
  });
  const receive = useMutation({
    mutationFn: (id: string) => adminReturnsApi.receive(id),
    ...onChange("Marked received"),
  });
  const complete = useMutation({
    mutationFn: (id: string) => adminReturnsApi.complete(id),
    ...onChange("Return completed"),
  });
  const refund = useMutation({
    mutationFn: (id: string) => adminReturnsApi.refund(id),
    ...onChange("DEMO refund completed"),
  });

  const list = (returns.data ?? []).filter((r) => filter === "all" || r.status === filter);

  const isBusy =
    approve.isPending ||
    reject.isPending ||
    pickup.isPending ||
    receive.isPending ||
    complete.isPending ||
    refund.isPending;

  return (
    <>
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-semibold">Returns</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Moderate return requests and issue DEMO refunds. No real money moves.
            </p>
          </div>
          <Select value={filter} onValueChange={(v) => setFilter(v as typeof filter)}>
            <SelectTrigger className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FILTERS.map((f) => (
                <SelectItem key={f.value} value={f.value}>
                  {f.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {returns.isLoading ? (
          <Skeleton className="mt-8 h-64 w-full rounded-2xl" />
        ) : !list.length ? (
          <div className="mt-12 rounded-2xl border border-dashed border-border bg-muted/20 p-12 text-center">
            <RotateCcw className="mx-auto h-8 w-8 text-muted-foreground" />
            <p className="mt-3 text-muted-foreground">No returns in this state.</p>
          </div>
        ) : (
          <div className="mt-8 space-y-4">
            {list.map((r) => (
              <div key={r.id} className="rounded-2xl border border-border/60 bg-card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="font-mono text-xs text-muted-foreground">
                      Return #{r.id.slice(0, 8)} · Order #{r.order_id.slice(0, 8)}
                    </div>
                    <div className="mt-1 text-sm text-muted-foreground">
                      Requested {formatDateTime(r.created_at)}
                    </div>
                    <p className="mt-2 text-sm font-medium">{r.reason}</p>
                    {r.description && (
                      <p className="mt-1 text-sm text-muted-foreground">{r.description}</p>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <Badge className={statusColor[r.status] ?? ""}>{label(r.status)}</Badge>
                    {r.refund_status && (
                      <Badge variant="outline">Refund: {label(r.refund_status)}</Badge>
                    )}
                  </div>
                </div>

                <ul className="mt-3 space-y-1 text-sm text-muted-foreground">
                  {r.items.map((item) => (
                    <li key={item.id}>
                      Line <span className="font-mono">{item.order_item_id.slice(0, 8)}</span> ·
                      quantity {item.quantity}
                    </li>
                  ))}
                </ul>

                {r.images?.length ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {r.images.map((src) => {
                      const resolved = resolveImageUrl(src) ?? src;
                      return (
                        <a
                          key={src}
                          href={resolved}
                          target="_blank"
                          rel="noreferrer"
                          className="h-14 w-14 overflow-hidden rounded-lg border border-border/60"
                        >
                          <img
                            src={resolved}
                            alt="Return attachment"
                            className="h-full w-full object-cover"
                          />
                        </a>
                      );
                    })}
                  </div>
                ) : null}

                <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs text-muted-foreground">
                  {r.reviewed_at && <span>Reviewed {formatDateTime(r.reviewed_at)}</span>}
                  {r.pickup_at && <span>Picked up {formatDateTime(r.pickup_at)}</span>}
                  {r.received_at && <span>Received {formatDateTime(r.received_at)}</span>}
                  {r.completed_at && <span>Completed {formatDateTime(r.completed_at)}</span>}
                  {r.refund_amount != null && (
                    <span>Refund amount {formatCurrency(r.refund_amount)}</span>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-border/60 pt-4">
                  {r.status === "requested" && (
                    <>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => setRejecting(r)}
                        disabled={isBusy}
                      >
                        <XCircle className="mr-1.5 h-4 w-4" /> Reject
                      </Button>
                      <Button size="sm" onClick={() => approve.mutate(r.id)} disabled={isBusy}>
                        <CheckCircle2 className="mr-1.5 h-4 w-4" /> Approve
                      </Button>
                    </>
                  )}
                  {r.status === "approved" && (
                    <Button size="sm" onClick={() => pickup.mutate(r.id)} disabled={isBusy}>
                      <Truck className="mr-1.5 h-4 w-4" /> Mark picked up
                    </Button>
                  )}
                  {r.status === "picked_up" && (
                    <Button size="sm" onClick={() => receive.mutate(r.id)} disabled={isBusy}>
                      <PackageCheck className="mr-1.5 h-4 w-4" /> Mark received
                    </Button>
                  )}
                  {r.status === "received" && (
                    <Button size="sm" onClick={() => complete.mutate(r.id)} disabled={isBusy}>
                      <CheckCircle2 className="mr-1.5 h-4 w-4" /> Complete return
                    </Button>
                  )}
                  {r.status === "completed" && r.refund_status !== "completed" && (
                    <Button size="sm" onClick={() => refund.mutate(r.id)} disabled={isBusy}>
                      Issue DEMO refund
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Dialog open={!!rejecting} onOpenChange={(open) => !open && setRejecting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject this return?</DialogTitle>
            <DialogDescription>
              The customer will be notified. This decision is audited and cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={rejectNote}
            onChange={(e) => setRejectNote(e.target.value)}
            placeholder="Reason for rejection (optional)"
            maxLength={1000}
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRejecting(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={reject.isPending}
              onClick={() =>
                rejecting &&
                reject.mutate({ id: rejecting.id, reason: rejectNote.trim() || undefined })
              }
            >
              {reject.isPending ? "Rejecting…" : "Confirm rejection"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
