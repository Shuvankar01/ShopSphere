import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Tags, Power, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { brandsApi } from "@/lib/api/brands";
import { brandsAdminApi } from "@/lib/api/products";
import { resolveImageUrl } from "@/lib/media";
import type { Brand } from "@/lib/types";

export const Route = createFileRoute("/control-center/brands")({
  component: AdminBrands,
});

function AdminBrands() {
  const queryClient = useQueryClient();
  const [toggling, setToggling] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ["admin-brands"],
    queryFn: () => brandsApi.list(),
  });

  const brands = useMemo(() => query.data ?? [], [query.data]);

  const toggleBrand = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      brandsAdminApi.update(id, { is_active: isActive }),
    onSuccess: (_, { id, isActive }) => {
      queryClient.invalidateQueries({ queryKey: ["admin-brands"] });
      toast.success(isActive ? "Brand enabled" : "Brand disabled");
      setToggling(null);
    },
    onError: (e: { response?: { data?: { detail?: string } } }) => {
      toast.error(e.response?.data?.detail || "Failed to update brand");
      setToggling(null);
    },
  });

  const stats = useMemo(() => {
    const list: Brand[] = brands;
    return {
      total: list.length,
      active: list.filter((brand: Brand) => brand.is_active).length,
      withLogo: list.filter((brand: Brand) => !!brand.logo_url).length,
    };
  }, [brands]);

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="font-display text-3xl font-semibold">Brands</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manufacturer and label directory used by seller listings. Admins can enable or disable
            brands; editing brand details is done through the seller application process.
          </p>
        </div>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-border/60 bg-card p-5">
          <Tags className="h-5 w-5 text-accent" />
          <div className="mt-4 text-xs uppercase tracking-wider text-muted-foreground">
            Total brands
          </div>
          <div className="mt-1 text-2xl font-semibold">{stats.total}</div>
        </div>
        <div className="rounded-2xl border border-border/60 bg-card p-5">
          <div className="text-xs uppercase tracking-wider text-muted-foreground">Active</div>
          <div className="mt-1 text-2xl font-semibold">{stats.active}</div>
          <p className="mt-1 text-xs text-muted-foreground">Available to sellers</p>
        </div>
        <div className="rounded-2xl border border-border/60 bg-card p-5">
          <div className="text-xs uppercase tracking-wider text-muted-foreground">With logo</div>
          <div className="mt-1 text-2xl font-semibold">{stats.withLogo}</div>
          <p className="mt-1 text-xs text-muted-foreground">Brands with artwork</p>
        </div>
      </div>

      <div className="mt-6 overflow-hidden rounded-2xl border border-border/60 bg-card">
        {query.isLoading ? (
          <Skeleton className="h-64 w-full" />
        ) : query.isError ? (
          <div className="p-12 text-center">
            <AlertTriangle className="mx-auto h-8 w-8 text-destructive" />
            <h2 className="mt-3 font-display text-lg font-semibold">Unable to load brands</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {query.error instanceof Error
                ? query.error.message
                : "The brands endpoint did not respond."}
            </p>
            <Button size="sm" variant="outline" onClick={() => query.refetch()}>
              Try again
            </Button>
          </div>
        ) : brands.length === 0 ? (
          <div className="p-12 text-center">
            <Tags className="mx-auto h-8 w-8 text-muted-foreground" />
            <p className="mt-3 text-sm text-muted-foreground">No brands yet.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Brand</TableHead>
                  <TableHead className="text-left">Description</TableHead>
                  <TableHead className="text-center">Logo</TableHead>
                  <TableHead className="text-center">Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {brands.map((brand) => {
                  const logoSrc = resolveImageUrl(brand.logo_url) ?? brand.logo_url;
                  return (
                    <TableRow key={brand.id} className={brand.is_active ? "" : "opacity-60"}>
                      <TableCell className="font-medium">{brand.name}</TableCell>
                      <TableCell className="max-w-xs truncate text-sm text-muted-foreground">
                        {brand.description || "—"}
                      </TableCell>
                      <TableCell className="text-center">
                        {logoSrc ? (
                          <img
                            src={logoSrc}
                            alt={brand.name}
                            className="h-8 w-8 rounded-md object-cover border border-border/60"
                          />
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge
                          variant="outline"
                          className={
                            brand.is_active
                              ? "bg-accent/15 text-accent-foreground capitalize"
                              : "capitalize"
                          }
                        >
                          {brand.is_active ? "Active" : "Disabled"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant={brand.is_active ? "destructive" : "default"}
                          onClick={() =>
                            toggleBrand.mutate({ id: brand.id, isActive: !brand.is_active })
                          }
                          disabled={toggling === brand.id}
                        >
                          {toggling === brand.id ? "…" : brand.is_active ? "Disable" : "Enable"}
                        </Button>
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
  );
}
