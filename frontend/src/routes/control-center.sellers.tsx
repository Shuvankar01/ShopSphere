import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { ArrowUpRight, Boxes, IndianRupee, Search, Store, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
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
import { adminApi } from "@/lib/api/admin";
import { formatCurrency, formatDate } from "@/lib/format";
import type { UserDetail } from "@/lib/types";

export const Route = createFileRoute("/control-center/sellers")({
  component: AdminSellers,
});

function AdminSellers() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const query = useQuery({
    queryKey: ["admin-sellers", search, statusFilter],
    queryFn: () =>
      adminApi.sellers({
        q: search || undefined,
        status: statusFilter === "all" ? undefined : statusFilter,
      }),
  });

  const sellers = useMemo(() => query.data ?? [], [query.data]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    const st = statusFilter;
    return sellers.filter((s) => {
      if (q && !s.full_name.toLowerCase().includes(q) && !s.email.toLowerCase().includes(q)) {
        return false;
      }
      if (st !== "all" && s.status !== st) return false;
      return true;
    });
  }, [sellers, search, statusFilter]);

  const totals = useMemo(
    () => ({
      sellers: sellers.length,
      activeSellers: sellers.filter((s) => s.status === "active").length,
      listings: sellers.reduce((sum, s) => sum + s.active_listing_count, 0),
      orders: sellers.reduce((sum, s) => sum + s.order_count, 0),
    }),
    [sellers],
  );

  const loading = query.isLoading;

  const statusBadge = (status: string) => {
    switch (status) {
      case "active":
        return <Badge className="bg-accent/15 text-accent-foreground">Active</Badge>;
      case "suspended":
        return <Badge variant="outline">Suspended</Badge>;
      case "deactivated":
        return <Badge variant="destructive">Deactivated</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold">Seller Directory</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Approved sellers: store details, account status, listings, orders and performance.
          </p>
        </div>
        <Link
          to="/control-center/seller-applications"
          className="inline-flex items-center gap-1.5 rounded-lg border border-border/60 bg-card px-3 py-1.5 text-sm font-medium hover:border-accent/60 hover:text-accent"
        >
          Application review <ArrowUpRight className="h-4 w-4" />
        </Link>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-border/60 bg-card p-5">
          <Users className="h-5 w-5 text-accent" />
          <div className="mt-4 text-xs uppercase tracking-wider text-muted-foreground">
            Seller accounts
          </div>
          <div className="mt-1 text-2xl font-semibold">{totals.sellers}</div>
          <p className="mt-1 text-xs text-muted-foreground">{totals.activeSellers} active</p>
        </div>
        <div className="rounded-2xl border border-border/60 bg-card p-5">
          <Store className="h-5 w-5 text-accent" />
          <div className="mt-4 text-xs uppercase tracking-wider text-muted-foreground">
            Active listings
          </div>
          <div className="mt-1 text-2xl font-semibold">{totals.listings}</div>
          <p className="mt-1 text-xs text-muted-foreground">Published products</p>
        </div>
        <div className="rounded-2xl border border-border/60 bg-card p-5">
          <IndianRupee className="h-5 w-5 text-accent" />
          <div className="mt-4 text-xs uppercase tracking-wider text-muted-foreground">Orders</div>
          <div className="mt-1 text-2xl font-semibold">{totals.orders}</div>
          <p className="mt-1 text-xs text-muted-foreground">Across seller catalogs</p>
        </div>
        <div className="rounded-2xl border border-border/60 bg-card p-5">
          <Boxes className="h-5 w-5 text-amber-500" />
          <div className="mt-4 text-xs uppercase tracking-wider text-muted-foreground">
            Pending applications
          </div>
          <div className="mt-1 text-2xl font-semibold">
            {sellers.filter((s) => s.application_status === "pending").length}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">Awaiting admin review</p>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search sellers by name, email or store"
            className="pl-9"
          />
        </div>
        <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as string)}>
          <SelectTrigger className="w-48">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="suspended">Suspended</SelectItem>
            <SelectItem value="deactivated">Deactivated</SelectItem>
          </SelectContent>
        </Select>
        <Badge variant="outline">{visible.length} sellers</Badge>
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl border border-border/60 bg-card">
        {loading ? (
          <Skeleton className="h-64 w-full" />
        ) : !visible.length ? (
          <div className="p-12 text-center">
            <Store className="mx-auto h-8 w-8 text-muted-foreground" />
            <p className="mt-3 text-sm text-muted-foreground">
              {sellers.length === 0 ? "No sellers found." : "No sellers match your filters."}
            </p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Seller / Store</TableHead>
                <TableHead>Joined</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Products</TableHead>
                <TableHead className="text-right">Active</TableHead>
                <TableHead className="text-right">Orders</TableHead>
                <TableHead className="text-right">Application</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((s) => (
                <TableRow key={s.id}>
                  <TableCell>
                    <div className="font-medium">{s.full_name}</div>
                    <div className="text-xs text-muted-foreground">
                      {s.store_name || "—"} · {s.email}
                    </div>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {formatDate(s.created_at)}
                  </TableCell>
                  <TableCell>{statusBadge(s.status)}</TableCell>
                  <TableCell className="text-right">{s.product_count}</TableCell>
                  <TableCell className="text-right">{s.active_listing_count}</TableCell>
                  <TableCell className="text-right">{s.order_count}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className="text-xs capitalize">
                      {s.application_status || "n/a"}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
    </div>
  );
}
