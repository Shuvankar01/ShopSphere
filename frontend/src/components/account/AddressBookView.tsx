import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { z } from "zod";
import {
  AlertCircle,
  CheckCircle2,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Star,
  Trash2,
} from "lucide-react";
import { AccountShell } from "@/components/account/AccountShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { PremiumBadge } from "@/components/ui/premium";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { addressesApi } from "@/lib/api/addresses";
import { addressSchema } from "@/lib/schemas";
import type { Address, AddressInput } from "@/lib/types";
import { cn } from "@/lib/utils";

type AddressFormValues = z.infer<typeof addressSchema>;

const DEFAULT_FORM_VALUES: AddressFormValues = {
  label: "Home",
  recipient_name: "",
  phone: "",
  line1: "",
  line2: "",
  city: "",
  state: "",
  postal_code: "",
  country: "India",
  is_default: false,
};

export function AddressBookView() {
  const qc = useQueryClient();
  const addressesQuery = useQuery({
    queryKey: ["addresses"],
    queryFn: () => addressesApi.list(),
  });

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingAddress, setEditingAddress] = useState<Address | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Address | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<AddressFormValues>({
    resolver: zodResolver(addressSchema),
    defaultValues: DEFAULT_FORM_VALUES,
  });

  const addresses = addressesQuery.data ?? [];

  const invalidateCaches = () => {
    qc.invalidateQueries({ queryKey: ["addresses"] });
    qc.invalidateQueries({ queryKey: ["checkout-quote"] });
  };

  const openCreateDialog = () => {
    setEditingAddress(null);
    setServerError(null);
    reset({
      ...DEFAULT_FORM_VALUES,
      is_default: addresses.length === 0,
    });
    setDialogOpen(true);
  };

  const openEditDialog = (addr: Address) => {
    setEditingAddress(addr);
    setServerError(null);
    reset({
      label: addr.label || "Home",
      recipient_name: addr.recipient_name,
      phone: addr.phone ?? "",
      line1: addr.line1,
      line2: addr.line2 ?? "",
      city: addr.city,
      state: addr.state ?? "",
      postal_code: addr.postal_code,
      country: addr.country,
      is_default: addr.is_default,
    });
    setDialogOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async (values: AddressFormValues) => {
      const payload: AddressInput = {
        label: values.label.trim(),
        recipient_name: values.recipient_name.trim(),
        phone: values.phone?.trim() || undefined,
        line1: values.line1.trim(),
        line2: values.line2?.trim() || undefined,
        city: values.city.trim(),
        state: values.state?.trim() || undefined,
        postal_code: values.postal_code.trim(),
        country: values.country.trim(),
        is_default: values.is_default,
      };
      if (editingAddress) {
        return addressesApi.update(editingAddress.id, payload);
      }
      return addressesApi.create(payload);
    },
    onSuccess: () => {
      const msg = editingAddress
        ? "Address updated. Active checkout quotes will refresh automatically."
        : "New delivery address added to your address book.";
      setServerError(null);
      setStatusNotice(msg);
      toast.dismiss();
      toast.success(editingAddress ? "Address updated" : "Address added");
      setDialogOpen(false);
      invalidateCaches();
    },
    onError: (e: Error) => {
      const msg = e.message || "Could not save address";
      setServerError(msg);
      toast.dismiss();
      toast.error(msg);
    },
  });

  const setDefaultMutation = useMutation({
    mutationFn: (id: string) => addressesApi.setDefault(id),
    onSuccess: () => {
      setStatusNotice("Default delivery address updated.");
      toast.dismiss();
      toast.success("Default address updated");
      invalidateCaches();
    },
    onError: (e: Error) => {
      toast.dismiss();
      toast.error(e.message || "Could not update default address");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => addressesApi.remove(id),
    onSuccess: () => {
      const wasOnly = addresses.length === 1;
      setDeleteTarget(null);
      setStatusNotice(
        wasOnly
          ? "Address removed. You will need to enter or add a new delivery address at checkout."
          : "Address removed from your address book.",
      );
      toast.dismiss();
      toast.success("Address removed");
      invalidateCaches();
    },
    onError: (e: Error) => {
      toast.dismiss();
      toast.error(e.message || "Could not remove address");
    },
  });

  const isAnyMutationPending =
    saveMutation.isPending || setDefaultMutation.isPending || deleteMutation.isPending;

  const cannotDeleteDefault = !!deleteTarget?.is_default && addresses.length > 1;

  return (
    <AccountShell
      title="Buyer Delivery Address Book"
      subtitle="Manage your saved delivery destinations and default shipping address for checkout."
    >
      <div className="rounded-xl border border-border/60 bg-card p-6 shadow-xs sm:p-8">
        <div className="mb-5 rounded-lg border border-border/60 bg-muted/30 px-3.5 py-2.5 text-xs text-muted-foreground">
          These are <strong className="text-foreground">buyer delivery addresses</strong> used for
          receiving your orders.{" "}
          <Link to="/seller/addresses" className="font-medium text-primary hover:underline">
            Sellers: manage pickup / dispatch locations separately →
          </Link>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/60 pb-5">
          <div>
            <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-foreground">
              <MapPin className="h-4 w-4 text-primary" />
              <span>Saved delivery addresses</span>
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {addressesQuery.isLoading
                ? "Loading saved addresses…"
                : `${addresses.length} saved ${addresses.length === 1 ? "address" : "addresses"}`}
            </p>
          </div>
          <Button
            type="button"
            onClick={openCreateDialog}
            disabled={isAnyMutationPending}
            className="min-h-[44px] gap-1.5"
          >
            <Plus className="h-4 w-4" />
            <span>Add new address</span>
          </Button>
        </div>

        {statusNotice && (
          <div
            role="status"
            className="mt-5 flex items-start gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-300"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{statusNotice}</span>
          </div>
        )}

        {addressesQuery.isLoading ? (
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <Skeleton className="h-40 w-full rounded-xl" />
            <Skeleton className="h-40 w-full rounded-xl" />
          </div>
        ) : addressesQuery.isError ? (
          <div
            role="alert"
            className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Could not load your saved addresses.</span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => addressesQuery.refetch()}
              className="min-h-[44px] gap-1.5"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Retry</span>
            </Button>
          </div>
        ) : addresses.length === 0 ? (
          <div className="mt-6 rounded-xl border border-dashed border-border bg-muted/20 p-8 text-center">
            <MapPin className="mx-auto h-8 w-8 text-muted-foreground/60" />
            <h3 className="mt-3 font-display text-base font-semibold text-foreground">
              No saved addresses yet
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Add a delivery destination to pre-fill checkout and manage your default shipping
              address.
            </p>
            <Button type="button" onClick={openCreateDialog} className="mt-5 min-h-[44px] gap-1.5">
              <Plus className="h-4 w-4" />
              <span>Add address</span>
            </Button>
          </div>
        ) : (
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {addresses.map((addr) => {
              const blockDelete = addr.is_default && addresses.length > 1;
              return (
                <article
                  key={addr.id}
                  aria-label={`${addr.recipient_name}${addr.is_default ? " (Default)" : ""}`}
                  className={cn(
                    "flex flex-col justify-between rounded-xl border p-5 text-sm transition-colors motion-reduce:transition-none",
                    addr.is_default
                      ? "border-primary/60 bg-primary/[0.03] ring-1 ring-primary/30"
                      : "border-border/60 bg-card",
                  )}
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">{addr.recipient_name}</span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {addr.label && (
                          <PremiumBadge variant="muted" size="sm">
                            {addr.label}
                          </PremiumBadge>
                        )}
                        {addr.is_default && (
                          <PremiumBadge variant="secondary" size="sm">
                            Default
                          </PremiumBadge>
                        )}
                      </div>
                    </div>

                    <div className="mt-2.5 space-y-0.5 text-xs text-muted-foreground">
                      <p className="text-foreground/90">{addr.line1}</p>
                      {addr.line2 && <p>{addr.line2}</p>}
                      <p>
                        {addr.city}
                        {addr.state ? `, ${addr.state}` : ""} {addr.postal_code}
                      </p>
                      <p className="font-medium text-foreground/80">{addr.country}</p>
                      {addr.phone && <p className="pt-1">Phone: {addr.phone}</p>}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-border/50 pt-3">
                    {!addr.is_default && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isAnyMutationPending}
                        onClick={() => setDefaultMutation.mutate(addr.id)}
                        className="min-h-[44px] gap-1 text-xs"
                      >
                        <Star className="h-3.5 w-3.5" />
                        <span>Set as default</span>
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={isAnyMutationPending}
                      onClick={() => openEditDialog(addr)}
                      className="min-h-[44px] gap-1 text-xs"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={isAnyMutationPending || blockDelete}
                      title={
                        blockDelete
                          ? "Set another address as default before deleting this one"
                          : "Delete address"
                      }
                      onClick={() => setDeleteTarget(addr)}
                      className="min-h-[44px] gap-1 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete</span>
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Add / Edit Address Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingAddress ? "Edit delivery address" : "Add new address"}
            </DialogTitle>
            <DialogDescription>
              {editingAddress
                ? "Updating a saved address invalidates any unsubmitted checkout quote."
                : "Enter your delivery destination details. Fields marked with * are required."}
            </DialogDescription>
          </DialogHeader>

          {serverError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{serverError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit((v) => saveMutation.mutate(v))} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="book-addr-label">
                  Address label <span className="text-destructive">*</span>
                </Label>
                <Input id="book-addr-label" placeholder="Home, Work" {...register("label")} />
                {errors.label && <p className="text-xs text-destructive">{errors.label.message}</p>}
              </div>
              <div className="space-y-1">
                <Label htmlFor="book-addr-phone">Phone (optional)</Label>
                <Input id="book-addr-phone" placeholder="e.g. 9876543210" {...register("phone")} />
                {errors.phone && <p className="text-xs text-destructive">{errors.phone.message}</p>}
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="book-addr-recipient">
                  Recipient full name <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="book-addr-recipient"
                  placeholder="e.g. Meera Krishnan"
                  {...register("recipient_name")}
                />
                {errors.recipient_name && (
                  <p className="text-xs text-destructive">{errors.recipient_name.message}</p>
                )}
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="book-addr-line1">
                  Address line 1 <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="book-addr-line1"
                  placeholder="e.g. 18 Park Street"
                  {...register("line1")}
                />
                {errors.line1 && <p className="text-xs text-destructive">{errors.line1.message}</p>}
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="book-addr-line2">Address line 2 (optional)</Label>
                <Input
                  id="book-addr-line2"
                  placeholder="Apartment, suite, floor"
                  {...register("line2")}
                />
                {errors.line2 && <p className="text-xs text-destructive">{errors.line2.message}</p>}
              </div>
              <div className="space-y-1">
                <Label htmlFor="book-addr-city">
                  City <span className="text-destructive">*</span>
                </Label>
                <Input id="book-addr-city" placeholder="e.g. Kolkata" {...register("city")} />
                {errors.city && <p className="text-xs text-destructive">{errors.city.message}</p>}
              </div>
              <div className="space-y-1">
                <Label htmlFor="book-addr-state">State / Province (optional)</Label>
                <Input id="book-addr-state" placeholder="e.g. West Bengal" {...register("state")} />
                {errors.state && <p className="text-xs text-destructive">{errors.state.message}</p>}
              </div>
              <div className="space-y-1">
                <Label htmlFor="book-addr-postal">
                  Postal code <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="book-addr-postal"
                  placeholder="e.g. 700016"
                  {...register("postal_code")}
                />
                {errors.postal_code && (
                  <p className="text-xs text-destructive">{errors.postal_code.message}</p>
                )}
              </div>
              <div className="space-y-1">
                <Label htmlFor="book-addr-country">
                  Country <span className="text-destructive">*</span>
                </Label>
                <Input id="book-addr-country" placeholder="e.g. India" {...register("country")} />
                {errors.country && (
                  <p className="text-xs text-destructive">{errors.country.message}</p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              <input
                id="book-addr-default"
                type="checkbox"
                {...register("is_default")}
                className="h-4 w-4 rounded border-input text-primary focus:ring-primary"
              />
              <Label htmlFor="book-addr-default" className="cursor-pointer text-xs font-normal">
                Set as my default delivery address
              </Label>
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
                className="min-h-[44px]"
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saveMutation.isPending} className="min-h-[44px]">
                {saveMutation.isPending
                  ? "Saving…"
                  : editingAddress
                    ? "Save changes"
                    : "Save address"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete saved address?</DialogTitle>
            <DialogDescription>
              {cannotDeleteDefault
                ? "This address is currently your default delivery address. Set another saved address as default before deleting this one."
                : deleteTarget?.is_default
                  ? "This is your only saved address and is currently set as default. Deleting it means you will need to enter or add a new delivery address at checkout. Historical order snapshots will not be affected."
                  : "This will deactivate the address so it can no longer be selected at checkout. Existing historical order snapshots will remain unchanged."}
            </DialogDescription>
          </DialogHeader>

          {deleteTarget && (
            <div className="rounded-lg border border-border/60 bg-muted/20 p-3 text-xs">
              <p className="font-semibold text-foreground">{deleteTarget.recipient_name}</p>
              <p className="text-muted-foreground">
                {deleteTarget.line1}, {deleteTarget.city} {deleteTarget.postal_code}
              </p>
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              className="min-h-[44px]"
            >
              Cancel
            </Button>
            {!cannotDeleteDefault && (
              <Button
                type="button"
                variant="destructive"
                disabled={deleteMutation.isPending}
                onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
                className="min-h-[44px]"
              >
                {deleteMutation.isPending ? "Deleting…" : "Delete address"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AccountShell>
  );
}
