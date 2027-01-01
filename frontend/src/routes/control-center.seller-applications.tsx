import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, FileText, Search, UserRoundCheck, X, Clock } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { adminApi } from "@/lib/api/admin";
import { formatDateTime } from "@/lib/format";
import type {
  PaginatedSellerApplications,
  SellerApplication,
  SellerApplicationStatus,
} from "@/lib/types";

export const Route = createFileRoute("/control-center/seller-applications")({
  component: AdminSellerApplications,
});

type AppFilter = "all" | "pending" | "approved" | "rejected";

function AdminSellerApplications() {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<AppFilter>("pending");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [reviewDialog, setReviewDialog] = useState<SellerApplication | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [kycPreviewUrl, setKycPreviewUrl] = useState<string | null>(null);
  const [kycLoading, setKycLoading] = useState(false);

  useEffect(() => {
    return () => {
      if (kycPreviewUrl) URL.revokeObjectURL(kycPreviewUrl);
    };
  }, [kycPreviewUrl]);

  const closeDialog = () => {
    if (kycPreviewUrl) {
      URL.revokeObjectURL(kycPreviewUrl);
      setKycPreviewUrl(null);
    }
    setReviewDialog(null);
    setReviewNote("");
  };

  const loadKycDocument = async (appId: string) => {
    setKycLoading(true);
    try {
      const blob = await adminApi.fetchSellerApplicationDocumentBlob(appId);
      if (kycPreviewUrl) URL.revokeObjectURL(kycPreviewUrl);
      setKycPreviewUrl(URL.createObjectURL(blob));
    } catch (e) {
      toast.error((e as Error).message || "Could not load verification document");
    } finally {
      setKycLoading(false);
    }
  };

  const params = {
    status: filter === "all" ? undefined : filter,
    page,
    limit: 24,
  };

  const query = useQuery({
    queryKey: ["admin-seller-applications", params],
    queryFn: () => adminApi.sellerApplications(params),
  });

  const apps = useMemo(() => query.data?.items ?? [], [query.data?.items]);
  const total = query.data?.total ?? 0;

  const review = useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: { action: "approve" | "reject"; admin_reason?: string | null };
    }) => adminApi.reviewSellerApplication(id, data),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["admin-seller-applications"] });
      toast.success(
        updated.status === "approved"
          ? `Application for "${updated.store_name}" approved — seller role activated`
          : `Application for "${updated.store_name}" rejected`,
      );
      setReviewDialog(null);
      setReviewNote("");
      if (kycPreviewUrl) {
        URL.revokeObjectURL(kycPreviewUrl);
        setKycPreviewUrl(null);
      }
    },
    onError: (e: Error & { response?: { data?: { detail?: string } } }) => {
      toast.error(e.response?.data?.detail || e.message || "Failed to review application");
    },
  });

  const visibleApps = useMemo(() => {
    const q = search.trim().toLowerCase();
    return apps.filter((a) => {
      if (
        q &&
        !a.store_name.toLowerCase().includes(q) &&
        !a.contact_email.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [apps, search]);

  const counts = useMemo(
    () => ({
      pending: apps.filter((a) => a.status === "pending").length,
      approved: apps.filter((a) => a.status === "approved").length,
      rejected: apps.filter((a) => a.status === "rejected").length,
    }),
    [apps],
  );

  const totalPages = Math.ceil(total / 24) || 1;

  const statusBadge = (status: SellerApplicationStatus) => {
    switch (status) {
      case "pending":
        return <Badge variant="outline">Pending</Badge>;
      case "approved":
        return <Badge className="bg-accent/15 text-accent-foreground">Approved</Badge>;
      case "rejected":
        return <Badge variant="destructive">Rejected</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold">Seller Applications</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Review and approve/reject seller onboarding applications. Approval activates the seller
            role.
          </p>
        </div>
        <div className="flex gap-2">
          <Badge variant="outline" className="gap-1.5">
            <Clock className="h-3.5 w-3.5 text-muted-foreground" />
            {counts.pending} pending
          </Badge>
          <Badge variant="outline" className="gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-accent" />
            {counts.approved} approved
          </Badge>
          <Badge variant="outline" className="gap-1.5">
            <X className="h-3.5 w-3.5 text-muted-foreground" />
            {counts.rejected} rejected
          </Badge>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by store name or contact email"
            className="pl-9"
          />
        </div>
        <Select
          value={filter}
          onValueChange={(v) => {
            setFilter(v as AppFilter);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-48">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Applications</SelectItem>
            <SelectItem value="pending">Pending Review</SelectItem>
            <SelectItem value="approved">Approved</SelectItem>
            <SelectItem value="rejected">Rejected</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl border border-border/60 bg-card">
        {query.isLoading ? (
          <Skeleton className="h-64 w-full" />
        ) : !visibleApps.length ? (
          <div className="p-12 text-center">
            <UserRoundCheck className="mx-auto h-8 w-8 text-muted-foreground" />
            <p className="mt-3 text-sm text-muted-foreground">
              {apps.length === 0 ? "No seller applications yet." : "No applications match."}
            </p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Store</TableHead>
                <TableHead>Applicant</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead className="text-right">Status</TableHead>
                <TableHead className="text-right">Submitted</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibleApps.map((app) => (
                <TableRow key={app.id}>
                  <TableCell className="font-medium">{app.store_name}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {app.requested_by_name || "—"}
                  </TableCell>
                  <TableCell className="text-muted-foreground text-sm">
                    {app.contact_email}
                  </TableCell>
                  <TableCell className="text-right">{statusBadge(app.status)}</TableCell>
                  <TableCell className="text-right text-muted-foreground text-sm">
                    {formatDateTime(app.created_at)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      size="sm"
                      variant={app.status === "pending" ? "default" : "outline"}
                      onClick={() => {
                        setReviewDialog(app);
                        setReviewNote(app.admin_reason ?? "");
                        setKycPreviewUrl(null);
                      }}
                    >
                      {app.status === "pending" ? "Review" : "View"}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {total > 0 && (
          <div className="border-t border-border/60 bg-muted/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="text-sm text-muted-foreground">
              Showing {visibleApps.length} of {total} applications
            </div>
            <div className="flex items-center gap-2 text-sm">
              <Button
                size="sm"
                variant="outline"
                disabled={page === 1}
                onClick={() => setPage(page - 1)}
              >
                Prev
              </Button>
              <span className="text-muted-foreground">
                Page {page} of {totalPages}
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={page === totalPages}
                onClick={() => setPage(page + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </div>

      <Dialog
        open={!!reviewDialog}
        onOpenChange={(open) => {
          if (!open) closeDialog();
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {reviewDialog?.status === "pending" ? "Review Application" : "Application Details"}
            </DialogTitle>
            <DialogDescription>
              {reviewDialog?.store_name}
              {reviewDialog?.requested_by_name ? ` by ${reviewDialog.requested_by_name}` : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label className="text-xs text-muted-foreground">Store name</Label>
                <p className="font-medium">{reviewDialog?.store_name}</p>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Status</Label>
                <div className="mt-0.5">
                  {reviewDialog ? statusBadge(reviewDialog.status) : null}
                </div>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Registered business name</Label>
                <p className="text-muted-foreground">{reviewDialog?.business_name || "—"}</p>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Applicant</Label>
                <p className="text-muted-foreground">{reviewDialog?.requested_by_name || "—"}</p>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Contact email</Label>
                <p className="text-muted-foreground break-all">{reviewDialog?.contact_email}</p>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Contact phone</Label>
                <p className="text-muted-foreground">{reviewDialog?.contact_phone || "—"}</p>
              </div>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">Operating business address</Label>
              <p className="text-muted-foreground">{reviewDialog?.address || "—"}</p>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">Tax Identifier (Masked)</Label>
              <p className="mt-0.5 w-fit rounded bg-muted/40 px-2 py-1 font-mono text-xs text-foreground">
                {reviewDialog?.tax_identifier_masked || "Not provided"}
              </p>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">KYC Verification Document</Label>
              {reviewDialog?.has_document ? (
                <div className="mt-1 space-y-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={kycLoading}
                    className="gap-1.5 text-xs"
                    onClick={() => reviewDialog && loadKycDocument(reviewDialog.id)}
                  >
                    <FileText className="h-3.5 w-3.5" />
                    {kycLoading
                      ? "Loading…"
                      : kycPreviewUrl
                        ? "Reload Document"
                        : "View Private KYC Document"}
                  </Button>
                  {kycPreviewUrl && (
                    <img
                      src={kycPreviewUrl}
                      alt="Seller KYC verification document"
                      className="max-h-64 w-full rounded-lg border border-border object-contain bg-muted/20"
                    />
                  )}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">No verification document uploaded</p>
              )}
            </div>
            {reviewDialog?.reviewed_at && (
              <div className="rounded-lg border border-border/60 bg-muted/20 p-3 text-xs text-muted-foreground">
                Reviewed on {formatDateTime(reviewDialog.reviewed_at)}
                {reviewDialog.admin_reason ? ` · Note: ${reviewDialog.admin_reason}` : ""}
              </div>
            )}
            {reviewDialog?.status === "pending" && (
              <div>
                <Label htmlFor="admin-review-note">Admin note (optional)</Label>
                <Textarea
                  id="admin-review-note"
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                  placeholder="Reason for approval or rejection…"
                  className="mt-1 h-24"
                />
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeDialog}>
              Close
            </Button>
            {reviewDialog?.status === "pending" && (
              <>
                <Button
                  variant="destructive"
                  disabled={review.isPending}
                  onClick={() => {
                    if (!reviewDialog) return;
                    review.mutate({
                      id: reviewDialog.id,
                      data: { action: "reject", admin_reason: reviewNote || null },
                    });
                  }}
                >
                  {review.isPending ? "Rejecting…" : "Reject"}
                </Button>
                <Button
                  disabled={review.isPending}
                  onClick={() => {
                    if (!reviewDialog) return;
                    review.mutate({
                      id: reviewDialog.id,
                      data: { action: "approve", admin_reason: reviewNote || null },
                    });
                  }}
                >
                  {review.isPending ? "Approving…" : "Approve & Activate Seller"}
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
