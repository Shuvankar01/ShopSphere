import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Check, Image, MessageSquareText, Star, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { adminApi } from "@/lib/api/admin";
import { formatDateTime } from "@/lib/format";
import { resolveImageUrl } from "@/lib/media";
import type { Review } from "@/lib/types";

export const Route = createFileRoute("/control-center/reviews")({
  component: AdminReviews,
});

type ReviewFilter = "all" | "pending" | "approved" | "rejected";

const statusStyles: Record<string, string> = {
  pending: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  approved: "bg-accent/15 text-accent-foreground",
  rejected: "bg-destructive/15 text-destructive",
};

function Stars({ rating }: { rating: number }) {
  return (
    <div className="flex items-center gap-0.5" aria-label={`${rating} out of 5 stars`}>
      {Array.from({ length: 5 }).map((_, index) => (
        <Star
          key={index}
          className={
            index < rating
              ? "h-3.5 w-3.5 fill-amber-400 text-amber-400"
              : "h-3.5 w-3.5 text-muted-foreground/40"
          }
        />
      ))}
    </div>
  );
}

function AdminReviews() {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<ReviewFilter>("pending");
  const [moderating, setModerating] = useState<Review | null>(null);
  const [moderationReason, setModerationReason] = useState("");

  const reviews = useQuery({
    queryKey: ["admin-reviews", filter],
    queryFn: () => adminApi.reviews(filter === "all" ? undefined : filter),
  });

  const rows = useMemo(() => reviews.data ?? [], [reviews.data]);
  const counts = useMemo(
    () => ({
      pending: rows.filter((review) => review.moderation_status === "pending").length,
      approved: rows.filter((review) => review.moderation_status === "approved").length,
      rejected: rows.filter((review) => review.moderation_status === "rejected").length,
      average:
        rows.length > 0
          ? Math.round((rows.reduce((sum, review) => sum + review.rating, 0) / rows.length) * 10) /
            10
          : 0,
    }),
    [rows],
  );

  const visible = rows.filter(
    (review) => filter === "all" || (review.moderation_status ?? "approved") === filter,
  );

  const moderate = useMutation({
    mutationFn: ({
      id,
      action,
      reason,
    }: {
      id: string;
      action: "approve" | "reject";
      reason?: string | null;
    }) => adminApi.moderateReview(id, action, reason),
    onSuccess: (updated, variables) => {
      queryClient.invalidateQueries({ queryKey: ["admin-reviews"] });
      queryClient.invalidateQueries({ queryKey: ["admin-products"] });
      toast.success(variables.action === "approve" ? "Review approved" : "Review rejected");
      setModerating(null);
      setModerationReason("");
    },
    onError: (error: Error) => toast.error(error.message || "Could not moderate review"),
  });

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold">Review Moderation</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Moderate customer reviews. Approved reviews drive the published product rating. Rejected
            reviews are hidden from the public catalog.
          </p>
        </div>
        <Select value={filter} onValueChange={(value) => setFilter(value as ReviewFilter)}>
          <SelectTrigger className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="approved">Approved</SelectItem>
            <SelectItem value="rejected">Rejected</SelectItem>
            <SelectItem value="all">All reviews</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-border/60 bg-card p-5">
          <MessageSquareText className="h-5 w-5 text-accent" />
          <div className="mt-4 text-xs uppercase tracking-wider text-muted-foreground">
            Total reviews
          </div>
          <div className="mt-1 text-2xl font-semibold">{rows.length}</div>
        </div>
        <div className="rounded-2xl border border-border/60 bg-card p-5">
          <div className="text-xs uppercase tracking-wider text-muted-foreground">Pending</div>
          <div className="mt-1 text-2xl font-semibold">{counts.pending}</div>
          <p className="mt-1 text-xs text-muted-foreground">Awaiting moderation</p>
        </div>
        <div className="rounded-2xl border border-border/60 bg-card p-5">
          <div className="text-xs uppercase tracking-wider text-muted-foreground">Approved</div>
          <div className="mt-1 text-2xl font-semibold">{counts.approved}</div>
          <p className="mt-1 text-xs text-muted-foreground">Published on products</p>
        </div>
        <div className="rounded-2xl border border-border/60 bg-card p-5">
          <div className="text-xs uppercase tracking-wider text-muted-foreground">
            Average rating
          </div>
          <div className="mt-1 text-2xl font-semibold">{counts.average || "—"}</div>
          <p className="mt-1 text-xs text-muted-foreground">All submitted reviews</p>
        </div>
      </div>

      <div className="mt-6 overflow-hidden rounded-2xl border border-border/60 bg-card">
        {reviews.isLoading ? (
          <Skeleton className="h-64 w-full" />
        ) : !visible.length ? (
          <div className="p-12 text-center">
            <MessageSquareText className="mx-auto h-8 w-8 text-muted-foreground" />
            <p className="mt-3 text-sm text-muted-foreground">
              {rows.length === 0
                ? "No reviews have been submitted yet."
                : "No reviews in this state."}
            </p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Reviewer</TableHead>
                <TableHead>Product</TableHead>
                <TableHead>Rating</TableHead>
                <TableHead>Comment</TableHead>
                <TableHead>Images</TableHead>
                <TableHead>Submitted</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Moderate</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((review) => {
                const status = review.moderation_status ?? "approved";
                const isPending = status === "pending";
                return (
                  <TableRow key={review.id}>
                    <TableCell>
                      <div className="font-medium">{review.user_name || "Customer"}</div>
                      {review.is_verified && (
                        <span className="ml-1 text-xs text-accent">Verified purchase</span>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      #{review.product_id.slice(0, 8)}
                    </TableCell>
                    <TableCell>
                      <Stars rating={review.rating} />
                    </TableCell>
                    <TableCell className="max-w-sm">
                      <p className="line-clamp-2 text-sm text-muted-foreground">
                        {review.comment || "No written comment"}
                      </p>
                    </TableCell>
                    <TableCell>
                      {review.images?.length ? (
                        <div className="flex gap-1">
                          {review.images.slice(0, 3).map((img, idx) => (
                            <img
                              key={idx}
                              src={resolveImageUrl(img.url) ?? img.url}
                              alt="Review image"
                              className="h-6 w-6 rounded-md object-cover"
                            />
                          ))}
                          {review.images.length > 3 && (
                            <Badge variant="outline" className="h-6 w-6 leading-none">
                              +{review.images.length - 3}
                            </Badge>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDateTime(review.created_at)}
                    </TableCell>
                    <TableCell>
                      <Badge className={statusStyles[status] ?? ""} variant="outline">
                        {status}
                      </Badge>
                      {review.moderation_reason && (
                        <div className="mt-1 text-xs text-muted-foreground truncate max-w-xs">
                          {review.moderation_reason}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {isPending ? (
                        <div className="flex gap-1">
                          <Button
                            size="sm"
                            variant="default"
                            onClick={() => {
                              setModerating(review);
                              setModerationReason("");
                            }}
                            disabled={moderate.isPending}
                          >
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => {
                              setModerating(review);
                              setModerationReason("");
                            }}
                            disabled={moderate.isPending}
                          >
                            Reject
                          </Button>
                        </div>
                      ) : (
                        <Button size="sm" variant="outline" disabled>
                          {status}
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </div>

      <Dialog
        open={!!moderating}
        onOpenChange={(open) => {
          if (!open) {
            setModerating(null);
            setModerationReason("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {moderating?.moderation_status === "pending"
                ? "Moderate Review"
                : "Review Already Moderated"}
            </DialogTitle>
            <DialogDescription>
              Review by <b>{moderating?.user_name || "Customer"}</b> on product{" "}
              <code className="font-mono">{moderating?.product_id.slice(0, 8)}</code>
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {moderating && (
              <>
                <div>
                  <RatingPreview review={moderating} />
                </div>
                {moderating.comment && (
                  <div>
                    <label className="text-xs font-medium text-muted-foreground">Comment</label>
                    <p className="text-sm">{moderating.comment}</p>
                  </div>
                )}
                {moderating.images?.length && (
                  <div>
                    <label className="text-xs font-medium text-muted-foreground">
                      Submitted images
                    </label>
                    <div className="flex gap-2">
                      {moderating.images.map((img, idx) => (
                        <img
                          key={idx}
                          src={resolveImageUrl(img.url) ?? img.url}
                          alt="Review image"
                          className="h-16 w-16 rounded-md object-cover border border-border/60"
                        />
                      ))}
                    </div>
                  </div>
                )}
                <div>
                  <label className="text-xs font-medium text-muted-foreground">
                    Moderation reason
                  </label>
                  <Textarea
                    value={moderationReason}
                    onChange={(e) => setModerationReason(e.target.value)}
                    placeholder="Reason for this moderation decision…"
                    className="h-32"
                  />
                </div>
              </>
            )}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setModerating(null);
                setModerationReason("");
              }}
            >
              Cancel
            </Button>
            {moderating?.moderation_status !== "pending" && (
              <Button variant="outline" disabled>
                Already moderated
              </Button>
            )}
            <Button
              variant="destructive"
              disabled={moderate.isPending || !moderating}
              onClick={() => {
                if (!moderating) return;
                moderate.mutate({
                  id: moderating.id,
                  action: "reject",
                  reason: moderationReason.trim() || null,
                });
              }}
            >
              {moderate.isPending ? "Rejecting…" : "Reject Review"}
            </Button>
            <Button
              disabled={moderate.isPending || !moderating}
              onClick={() => {
                if (!moderating) return;
                moderate.mutate({
                  id: moderating.id,
                  action: "approve",
                  reason: moderationReason.trim() || null,
                });
              }}
            >
              {moderate.isPending ? "Approving…" : "Approve Review"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function RatingPreview({ review }: { review: Review | null }) {
  if (!review) return null;
  return (
    <div className="flex items-center gap-3 mb-2">
      <Stars rating={review.rating} />
      <div className="text-sm text-muted-foreground">{review.rating} of 5</div>
      {review.is_verified && <span className="text-xs text-accent">Verified purchase</span>}
    </div>
  );
}
