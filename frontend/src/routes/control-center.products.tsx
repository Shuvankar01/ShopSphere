import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Search, Power, AlertTriangle, ChevronLeft, ChevronRight } from "lucide-react";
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
import { formatCurrency, formatDate } from "@/lib/format";
import type { PaginatedProducts } from "@/lib/types";

export const Route = createFileRoute("/control-center/products")({
  component: AdminProducts,
});

const PAGE_SIZE = 24;

function AdminProducts() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [toggling, setToggling] = useState<string | null>(null);

  // Reset to page 1 when the search query changes.
  useEffect(() => {
    setPage(1);
  }, [search]);

  const query = useQuery({
    queryKey: ["admin-products", search, page],
    queryFn: () =>
      adminApi.products({
        q: search.trim() || undefined,
        page,
        page_size: PAGE_SIZE,
      }),
  });

  const data = query.data;
  const products = data?.items ?? [];
  const total = data?.total ?? 0;
  const currentPage = data?.page ?? 1;
  const pageSize = data?.page_size ?? PAGE_SIZE;
  const totalPages = data?.total_pages ?? 0;

  const hasPrev = currentPage > 1;
  const hasNext = currentPage < totalPages;

  const toggleProduct = useMutation({
    mutationFn: (id: string) => adminApi.toggleProduct(id),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["admin-products"] });
      queryClient.invalidateQueries({ queryKey: ["admin-user-detail"] });
      toast.success(updated.is_active ? "Listing enabled" : "Listing disabled");
      setToggling(null);
    },
    onError: (e: { response?: { data?: { detail?: string } } }) => {
      toast.error(e.response?.data?.detail || "Failed to update listing");
      setToggling(null);
    },
  });

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="font-display text-3xl font-semibold">Products</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Catalog-wide view of all seller listings. Admins can enable or disable listings; editing
            product content is done by the seller.
          </p>
        </div>
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, SKU, or seller…"
            className="pl-9"
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-border/60 bg-card">
        {query.isLoading ? (
          <Skeleton className="h-64 w-full" />
        ) : query.isError ? (
          <div className="p-12 text-center">
            <AlertTriangle className="mx-auto h-8 w-8 text-destructive" />
            <h2 className="mt-3 font-display text-lg font-semibold">Unable to load products</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {query.error instanceof Error
                ? query.error.message
                : "The products endpoint did not respond."}
            </p>
            <Button size="sm" variant="outline" onClick={() => query.refetch()}>
              Try again
            </Button>
          </div>
        ) : products.length === 0 ? (
          <div className="p-12 text-center">
            <Power className="mx-auto h-8 w-8 text-muted-foreground" />
            <p className="mt-3 text-sm text-muted-foreground">
              {total === 0 ? "No products found." : "No products match your search."}
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead className="text-center">SKU</TableHead>
                    <TableHead className="text-right">Price</TableHead>
                    <TableHead className="text-center">Stock</TableHead>
                    <TableHead className="text-center">Status</TableHead>
                    <TableHead className="text-center">Seller</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {products.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="font-medium">{p.name}</TableCell>
                      <TableCell className="text-center text-muted-foreground text-sm font-mono">
                        {p.sku || "—"}
                      </TableCell>
                      <TableCell className="text-right">{formatCurrency(p.price)}</TableCell>
                      <TableCell className="text-center">{p.stock}</TableCell>
                      <TableCell className="text-center">
                        <Badge
                          variant="outline"
                          className={
                            p.is_active
                              ? "bg-accent/15 text-accent-foreground capitalize"
                              : "capitalize"
                          }
                        >
                          {p.is_active ? "Active" : "Disabled"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center text-muted-foreground text-sm font-mono">
                        #{p.seller_id.slice(0, 8)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant={p.is_active ? "destructive" : "default"}
                          onClick={() => toggleProduct.mutate(p.id)}
                          disabled={toggling === p.id}
                        >
                          {toggling === p.id ? "…" : p.is_active ? "Disable" : "Enable"}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {/* Pagination controls */}
            <div className="flex items-center justify-between gap-4 px-6 py-4 border-t border-border/60 bg-muted/30">
              <div className="text-sm text-muted-foreground">
                Showing <b>{Math.min((currentPage - 1) * pageSize + 1, total)}</b> to{" "}
                <b>{Math.min(currentPage * pageSize, total)}</b> of <b>{total}</b> results
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!hasPrev}
                  onClick={() => setPage(currentPage - 1)}
                >
                  <ChevronLeft className="h-4 w-4" /> Previous
                </Button>
                <span className="text-xs text-muted-foreground">
                  Page {currentPage} of {totalPages}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!hasNext}
                  onClick={() => setPage(currentPage + 1)}
                >
                  Next <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
