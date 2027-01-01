import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  Building2,
  CheckCircle2,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Star,
  Trash2,
  Warehouse,
} from "lucide-react";
import { toast } from "sonner";
import { SellerShell } from "@/components/layout/SellerShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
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
import { RequireAuth } from "@/lib/auth/RequireAuth";
import { sellerPickupAddressesApi } from "@/lib/api/sellerPickupAddresses";
import type { SellerPickupAddress, SellerPickupAddressInput } from "@/lib/types";

export const Route = createFileRoute("/seller/addresses")({
  component: () => (
    <RequireAuth roles={["seller", "admin"]}>
      <SellerPickupAddressesPage />
    </RequireAuth>
  ),
});

const LABEL_PRESETS = ["Warehouse", "Store", "Office", "Main Dispatch Location"];

const emptyForm: SellerPickupAddressInput = {
  label: "Warehouse",
  contact_name: "",
  phone: "",
  line1: "",
  line2: "",
  city: "",
  state: "",
  postal_code: "",
  country: "India",
  is_default: false,
};

function SellerPickupAddressesPage() {
  const queryClient = useQueryClient();
  const addressesQuery = useQuery({
    queryKey: ["seller-pickup-addresses"],
    queryFn: () => sellerPickupAddressesApi.list(),
  });

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<SellerPickupAddress | null>(null);
  const [form, setForm] = useState<SellerPickupAddressInput>(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["seller-pickup-addresses"] });
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      if (editing) {
        return sellerPickupAddressesApi.update(editing.id, form);
      }
      return sellerPickupAddressesApi.create(form);
    },
    onSuccess: () => {
      toast.success(editing ? "Pickup address updated" : "Pickup address saved");
      setDialogOpen(false);
      setEditing(null);
      setForm(emptyForm);
      setFormError(null);
      invalidate();
    },
    onError: (err: Error) => {
      setFormError(err.message || "Could not save pickup address");
    },
  });

  const setDefaultMutation = useMutation({
    mutationFn: (id: string) => sellerPickupAddressesApi.setDefault(id),
    onSuccess: () => {
      toast.success("Default pickup location updated");
      invalidate();
    },
    onError: (err: Error) => toast.error(err.message || "Could not update default"),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => sellerPickupAddressesApi.remove(id),
    onSuccess: () => {
      toast.success("Pickup address removed");
      invalidate();
    },
    onError: (err: Error) => toast.error(err.message || "Could not remove pickup address"),
  });

  const openCreate = () => {
    setEditing(null);
    setForm({ ...emptyForm, is_default: (addressesQuery.data?.length ?? 0) === 0 });
    setFormError(null);
    setDialogOpen(true);
  };

  const openEdit = (addr: SellerPickupAddress) => {
    setEditing(addr);
    setForm({
      label: addr.label,
      contact_name: addr.contact_name,
      phone: addr.phone,
      line1: addr.line1,
      line2: addr.line2 ?? "",
      city: addr.city,
      state: addr.state ?? "",
      postal_code: addr.postal_code,
      country: addr.country,
      is_default: addr.is_default,
    });
    setFormError(null);
    setDialogOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !form.label.trim() ||
      form.contact_name.trim().length < 2 ||
      form.phone.trim().length < 6 ||
      form.line1.trim().length < 3 ||
      form.city.trim().length < 2 ||
      form.postal_code.trim().length < 2 ||
      form.country.trim().length < 2
    ) {
      setFormError("Please fill all required dispatch location fields accurately.");
      return;
    }
    setFormError(null);
    saveMutation.mutate();
  };

  const addresses = addressesQuery.data ?? [];

  return (
    <SellerShell>
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-secondary/15 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-secondary">
              <Warehouse className="h-3 w-3" /> Seller Dispatch & Pickup
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold sm:text-3xl">
              Pickup / Dispatch Addresses
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              Manage the warehouses, stores, or dispatch locations where your orders are prepared
              for fulfilment. Separate from your personal buyer delivery addresses.
            </p>
          </div>
          <Button onClick={openCreate} className="min-h-[42px] gap-1.5">
            <Plus className="h-4 w-4" />
            <span>Add Pickup Address</span>
          </Button>
        </div>

        <div className="mt-5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-900 dark:text-amber-200">
          <strong>Fulfilment notice:</strong> Pickup locations are saved strictly to ShopSphere
          records and snapshotted onto order line items during seller fulfilment. No live courier
          pickup or physical collection is booked automatically.
        </div>

        {addressesQuery.isLoading ? (
          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
            <Skeleton className="h-44 w-full rounded-2xl" />
            <Skeleton className="h-44 w-full rounded-2xl" />
          </div>
        ) : addressesQuery.isError ? (
          <div className="mt-6 rounded-2xl border border-destructive/30 bg-destructive/5 p-6 text-center text-sm text-destructive">
            Could not load pickup addresses.
            <div className="mt-3">
              <Button variant="outline" size="sm" onClick={() => addressesQuery.refetch()}>
                Retry
              </Button>
            </div>
          </div>
        ) : addresses.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-border bg-muted/20 p-10 text-center">
            <Building2 className="mx-auto h-10 w-10 text-muted-foreground/60" />
            <h2 className="mt-4 text-sm font-semibold text-foreground">
              No pickup locations saved yet
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Add a warehouse, store, or office location so it can be attached to fulfilled orders.
            </p>
            <Button onClick={openCreate} className="mt-5 min-h-[42px] gap-1.5">
              <Plus className="h-4 w-4" /> Add your first pickup location
            </Button>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
            {addresses.map((addr) => (
              <article
                key={addr.id}
                className={`flex flex-col rounded-2xl border bg-card p-5 shadow-2xs transition-colors ${
                  addr.is_default ? "border-primary/60 ring-1 ring-primary/15" : "border-border/70"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="font-display text-sm font-semibold text-foreground break-words">
                      {addr.label}
                    </span>
                    {addr.is_default && (
                      <Badge className="gap-1 bg-primary text-primary-foreground text-[10px]">
                        <CheckCircle2 className="h-3 w-3" /> Default pickup
                      </Badge>
                    )}
                  </div>
                </div>

                <div className="mt-3 flex-1 space-y-1.5 text-xs text-muted-foreground">
                  <p className="font-medium text-foreground break-words">{addr.contact_name}</p>
                  <p className="flex items-start gap-1.5 break-words">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                      {addr.line1}
                      {addr.line2 ? `, ${addr.line2}` : ""}
                      <br />
                      {addr.city}
                      {addr.state ? `, ${addr.state}` : ""} — {addr.postal_code}
                      <br />
                      {addr.country}
                    </span>
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 shrink-0" />
                    <span className="font-mono">{addr.phone}</span>
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border/50 pt-3">
                  {!addr.is_default && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={setDefaultMutation.isPending}
                      onClick={() => setDefaultMutation.mutate(addr.id)}
                      className="h-8 gap-1 text-xs"
                    >
                      <Star className="h-3 w-3" /> Set default
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => openEdit(addr)}
                    className="h-8 gap-1 text-xs"
                  >
                    <Pencil className="h-3 w-3" /> Edit
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={deleteMutation.isPending}
                    onClick={() => deleteMutation.mutate(addr.id)}
                    className="h-8 gap-1 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive ml-auto"
                  >
                    <Trash2 className="h-3 w-3" /> Remove
                  </Button>
                </div>
              </article>
            ))}
          </div>
        )}

        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
            <DialogHeader>
              <DialogTitle>
                {editing ? "Edit Pickup Address" : "Add Pickup / Dispatch Address"}
              </DialogTitle>
              <DialogDescription>
                Saved pickup locations are private to your seller account and never shown on public
                product pages.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleSubmit} className="space-y-4">
              {formError && (
                <div
                  role="alert"
                  className="rounded-lg border border-destructive/40 bg-destructive/10 p-2.5 text-xs text-destructive"
                >
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="pickup-label-preset">Location type</Label>
                  <Select
                    value={LABEL_PRESETS.includes(form.label) ? form.label : "Custom"}
                    onValueChange={(val) => {
                      if (val !== "Custom") setForm((f) => ({ ...f, label: val }));
                    }}
                  >
                    <SelectTrigger id="pickup-label-preset">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {LABEL_PRESETS.map((p) => (
                        <SelectItem key={p} value={p}>
                          {p}
                        </SelectItem>
                      ))}
                      <SelectItem value="Custom">Custom label</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="pickup-label">Address label *</Label>
                  <Input
                    id="pickup-label"
                    value={form.label}
                    onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
                    placeholder="e.g. Bengaluru Warehouse"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="pickup-contact">Contact person / Business name *</Label>
                  <Input
                    id="pickup-contact"
                    value={form.contact_name}
                    onChange={(e) => setForm((f) => ({ ...f, contact_name: e.target.value }))}
                    placeholder="e.g. Northwind Dispatch"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pickup-phone">Contact phone *</Label>
                  <Input
                    id="pickup-phone"
                    value={form.phone}
                    onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                    placeholder="e.g. 9876543210"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pickup-line1">Address line 1 *</Label>
                <Input
                  id="pickup-line1"
                  value={form.line1}
                  onChange={(e) => setForm((f) => ({ ...f, line1: e.target.value }))}
                  placeholder="Street, building, industrial estate"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pickup-line2">Address line 2 (optional)</Label>
                <Input
                  id="pickup-line2"
                  value={form.line2 ?? ""}
                  onChange={(e) => setForm((f) => ({ ...f, line2: e.target.value }))}
                  placeholder="Floor, dock number, landmark"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="pickup-city">City *</Label>
                  <Input
                    id="pickup-city"
                    value={form.city}
                    onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pickup-state">State (optional)</Label>
                  <Input
                    id="pickup-state"
                    value={form.state ?? ""}
                    onChange={(e) => setForm((f) => ({ ...f, state: e.target.value }))}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="pickup-postal">Postal code *</Label>
                  <Input
                    id="pickup-postal"
                    value={form.postal_code}
                    onChange={(e) => setForm((f) => ({ ...f, postal_code: e.target.value }))}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pickup-country">Country *</Label>
                  <Input
                    id="pickup-country"
                    value={form.country}
                    onChange={(e) => setForm((f) => ({ ...f, country: e.target.value }))}
                    required
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={!!form.is_default}
                  onChange={(e) => setForm((f) => ({ ...f, is_default: e.target.checked }))}
                  className="h-4 w-4 rounded border-input"
                />
                <span>Set as default pickup / dispatch location</span>
              </label>

              <DialogFooter className="gap-2 sm:gap-0">
                <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saveMutation.isPending}>
                  {saveMutation.isPending ? "Saving…" : editing ? "Save changes" : "Save address"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    </SellerShell>
  );
}
