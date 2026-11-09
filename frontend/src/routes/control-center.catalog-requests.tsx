import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Check, ClipboardList, X } from "lucide-react";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { catalogRequestsApi } from "@/lib/api/products";
import { formatDateTime } from "@/lib/format";
import type { CatalogRequest, CatalogRequestStatus } from "@/lib/types";

export const Route = createFileRoute("/control-center/catalog-requests")({
  component: AdminCatalogRequests,
});

const statusOptions: { value: CatalogRequestStatus | "all"; label: string }[] = [
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "all", label: "All requests" },
];

function AdminCatalogRequests() {
  const qc = useQueryClient();
  const [status, setStatus] = useState<CatalogRequestStatus | "all">("pending");
  const [rejecting, setRejecting] = useState<CatalogRequest | null>(null);
  const [reviewNote, setReviewNote] = useState("");

  const requests = useQuery({
    queryKey: ["catalog-requests", status],
    queryFn: () => catalogRequestsApi.list(status === "all" ? undefined : status),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["catalog-requests"] });
    qc.invalidateQueries({ queryKey: ["categories"] });
    qc.invalidateQueries({ queryKey: ["brands"] });
  };

  const review = useMutation({
    mutationFn: (input: {
      request: CatalogRequest;
      action: "approve" | "reject";
      note?: string | null;
    }) =>
      catalogRequestsApi.review(input.request.id, {
        action: input.action,
        review_note: input.note ?? null,
      }),
    onSuccess: (result, input) => {
      invalidate();
      toast.success(
        input.action === "approve"
          ? `${result.request_type === "category" ? "Category" : "Brand"} "${result.name}" approved`
          : `Request "${result.name}" rejected`,
      );
      setRejecting(null);
      setReviewNote("");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <>
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-semibold">Catalog requests</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Sellers can propose new categories and brands. Approving a request creates the catalog
              entry immediately.
            </p>
          </div>
          <Select
            value={status}
            onValueChange={(v) => setStatus(v as CatalogRequestStatus | "all")}
          >
            <SelectTrigger className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {statusOptions.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="mt-8 overflow-hidden rounded-2xl border border-border/60 bg-card">
          {requests.isLoading ? (
            <Skeleton className="h-64 w-full" />
          ) : !requests.data?.length ? (
            <div className="p-12 text-center">
              <ClipboardList className="mx-auto h-8 w-8 text-muted-foreground" />
              <p className="mt-3 text-sm text-muted-foreground">
                No {status === "all" ? "" : `${status} `}catalog requests.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Type</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead>Requested by</TableHead>
                    <TableHead>Submitted</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {requests.data.map((request) => {
                    const isPending = request.status === "pending";
                    return (
                      <TableRow key={request.id}>
                        <TableCell>
                          <Badge variant="outline" className="capitalize">
                            {request.request_type}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-medium">{request.name}</TableCell>
                        <TableCell className="max-w-xs text-sm text-muted-foreground">
                          {request.description || "—"}
                          {request.review_note && (
                            <div className="mt-1 text-xs italic">
                              Review note: {request.review_note}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-sm">
                          {request.requested_by_name || request.requested_by.slice(0, 8)}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {formatDateTime(request.created_at)}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              request.status === "approved"
                                ? "secondary"
                                : request.status === "rejected"
                                  ? "destructive"
                                  : "outline"
                            }
                            className="capitalize"
                          >
                            {request.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button
                              size="sm"
                              variant="outline"
                              className="gap-1"
                              disabled={!isPending || review.isPending}
                              onClick={() => review.mutate({ request, action: "approve" })}
                            >
                              <Check className="h-3.5 w-3.5" /> Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="gap-1"
                              disabled={!isPending || review.isPending}
                              onClick={() => {
                                setRejecting(request);
                                setReviewNote("");
                              }}
                            >
                              <X className="h-3.5 w-3.5" /> Reject
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      </div>

      <Dialog
        open={rejecting !== null}
        onOpenChange={(open) => {
          if (!open) {
            setRejecting(null);
            setReviewNote("");
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Reject request</DialogTitle>
            <DialogDescription>
              Optionally explain why "{rejecting?.name}" was rejected. The seller will see this
              note.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={reviewNote}
            onChange={(e) => setReviewNote(e.target.value)}
            placeholder="Reason for rejection (optional)"
            rows={3}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejecting(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={review.isPending}
              onClick={() => {
                if (rejecting) {
                  review.mutate({
                    request: rejecting,
                    action: "reject",
                    note: reviewNote.trim() || null,
                  });
                }
              }}
            >
              {review.isPending ? "Rejecting…" : "Reject request"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
