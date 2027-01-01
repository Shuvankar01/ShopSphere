import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { AlertTriangle, Package, Plus, Minus, Save } from "lucide-react";
import { toast } from "sonner";
import { SellerShell } from "@/components/layout/SellerShell";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { RequireAuth } from "@/lib/auth/RequireAuth";
import { inventoryApi } from "@/lib/api/inventory";
import type { LowStockItem } from "@/lib/types";

export const Route = createFileRoute("/seller/inventory")({
  component: () => (
    <RequireAuth roles={["seller", "admin"]}>
      <SellerInventory />
    </RequireAuth>
  ),
});

function InventoryRow({ row }: { row: LowStockItem }) {
  const qc = useQueryClient();
  const inv = row.inventory;
  const [delta, setDelta] = useState(1);
  const [physical, setPhysicalInput] = useState(String(inv.physical_stock));
  const [threshold, setThreshold] = useState(String(inv.low_stock_threshold));
  const [note, setNote] = useState("");

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["seller-inventory"] });
    qc.invalidateQueries({ queryKey: ["seller-products"] });
  };

  const adjust = useMutation({
    mutationFn: (quantity: number) =>
      inventoryApi.adjust(row.product_id, { quantity, note: note.trim() || undefined }),
    onSuccess: () => {
      toast.success("Stock adjusted");
      setDelta(1);
      setNote("");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const setPhysical = useMutation({
    mutationFn: (value: number) =>
      inventoryApi.setStock(row.product_id, {
        physical_stock: value,
        low_stock_threshold: inv.low_stock_threshold,
      }),
    onSuccess: () => {
      toast.success("Stock level set");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const saveThreshold = useMutation({
    mutationFn: (value: number) =>
      inventoryApi.setStock(row.product_id, {
        physical_stock: inv.physical_stock,
        low_stock_threshold: value,
      }),
    onSuccess: () => {
      toast.success("Low-stock threshold saved");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deltaValue = Number.isFinite(delta) ? Math.trunc(delta) : 0;

  return (
    <TableRow>
      <TableCell>
        <Link
          to="/products/$id"
          params={{ id: row.product_id }}
          className="font-medium hover:underline"
        >
          {row.product_name}
        </Link>
        <div className="mt-1 text-xs text-muted-foreground">
          {inv.is_low_stock
            ? `At or below the ${inv.low_stock_threshold}-unit threshold`
            : "Stock level healthy"}
        </div>
      </TableCell>
      <TableCell>
        <div className="grid grid-cols-3 gap-2 text-center text-xs">
          <div className="rounded-lg bg-muted/40 px-2 py-1.5">
            <div className="text-base font-semibold">{inv.physical_stock}</div>
            <div className="text-muted-foreground">Physical</div>
          </div>
          <div className="rounded-lg bg-muted/40 px-2 py-1.5">
            <div className="text-base font-semibold">{inv.reserved_stock}</div>
            <div className="text-muted-foreground">Reserved</div>
          </div>
          <div className="rounded-lg bg-accent/10 px-2 py-1.5">
            <div className="text-base font-semibold text-accent">{inv.available_stock}</div>
            <div className="text-muted-foreground">Available</div>
          </div>
        </div>
      </TableCell>
      <TableCell>
        <Badge
          variant={inv.is_low_stock ? "destructive" : "secondary"}
          className={inv.is_low_stock ? "" : "bg-accent/15 text-accent-foreground"}
        >
          {inv.is_low_stock ? (
            <>
              <AlertTriangle className="mr-1 h-3 w-3" /> Low stock
            </>
          ) : (
            "In stock"
          )}
        </Badge>
      </TableCell>
      <TableCell>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            type="number"
            min={1}
            className="h-8 w-20"
            value={delta}
            onChange={(e) => setDelta(Math.max(1, Number(e.target.value) || 1))}
            aria-label="Adjustment quantity"
          />
          <Button
            size="sm"
            variant="outline"
            className="gap-1"
            disabled={adjust.isPending || deltaValue < 1}
            onClick={() => adjust.mutate(deltaValue)}
            title="Add stock"
          >
            <Plus className="h-3 w-3" /> Add
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="gap-1"
            disabled={adjust.isPending || deltaValue < 1 || deltaValue > inv.available_stock}
            onClick={() => adjust.mutate(-deltaValue)}
            title="Remove stock"
          >
            <Minus className="h-3 w-3" /> Remove
          </Button>
        </div>
        <Input
          className="mt-2 h-8 w-full max-w-56"
          placeholder="Optional adjustment note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </TableCell>
      <TableCell>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            type="number"
            min={0}
            className="h-8 w-24"
            value={physical}
            onChange={(e) => setPhysicalInput(e.target.value)}
            aria-label="Physical stock"
          />
          <Button
            size="sm"
            variant="outline"
            className="gap-1"
            disabled={setPhysical.isPending || !/^\d+$/.test(physical)}
            onClick={() => setPhysical.mutate(Number(physical))}
          >
            <Save className="h-3 w-3" /> Set
          </Button>
        </div>
      </TableCell>
      <TableCell>
        <div className="flex items-center gap-2">
          <Input
            type="number"
            min={0}
            className="h-8 w-20"
            value={threshold}
            onChange={(e) => setThreshold(e.target.value)}
            aria-label="Low-stock threshold"
          />
          <Button
            size="sm"
            variant="ghost"
            disabled={saveThreshold.isPending || !/^\d+$/.test(threshold)}
            onClick={() => saveThreshold.mutate(Number(threshold))}
          >
            Save
          </Button>
        </div>
      </TableCell>
    </TableRow>
  );
}

function SellerInventory() {
  const inventory = useQuery({
    queryKey: ["seller-inventory"],
    queryFn: () => inventoryApi.mine(),
  });
  const low = inventory.data?.filter((r) => r.inventory.is_low_stock) ?? [];

  return (
    <SellerShell>
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-semibold tracking-tight">Inventory</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Physical, reserved, and available stock for your products. Adjustments are recorded in
              the movement history.
            </p>
          </div>
          {low.length > 0 && (
            <Badge variant="destructive" className="gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5" /> {low.length} low-stock{" "}
              {low.length === 1 ? "item" : "items"}
            </Badge>
          )}
        </div>

        <div className="mt-8 overflow-hidden rounded-2xl border border-border/60 bg-card">
          {inventory.isLoading ? (
            <Skeleton className="h-64 w-full" />
          ) : !inventory.data?.length ? (
            <div className="p-12 text-center">
              <Package className="mx-auto h-8 w-8 text-muted-foreground" />
              <p className="mt-3 text-sm text-muted-foreground">
                No inventory yet. Create products to start tracking stock.
              </p>
              <Link to="/seller/products">
                <Button className="mt-5" variant="outline">
                  Go to products
                </Button>
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product</TableHead>
                    <TableHead>Stock breakdown</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Adjust (+/−)</TableHead>
                    <TableHead>Set physical</TableHead>
                    <TableHead>Low-stock threshold</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {inventory.data.map((row) => (
                    <InventoryRow key={row.product_id} row={row} />
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      </div>
    </SellerShell>
  );
}
