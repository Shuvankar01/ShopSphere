import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { z } from "zod";
import {
  AlertCircle,
  CheckCircle2,
  Lock,
  MapPin,
  Pencil,
  Plus,
  Shield,
  Star,
  Trash2,
  User as UserIcon,
} from "lucide-react";
import { AccountShell } from "@/components/account/AccountShell";

function getUserInitials(fullName?: string | null): string {
  if (!fullName || !fullName.trim()) return "U";
  const parts = fullName.trim().split(/\s+/);
  return parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}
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
import { useAuth } from "@/lib/auth/AuthContext";
import { usersApi } from "@/lib/api/users";
import { authApi } from "@/lib/api/auth";
import { addressesApi } from "@/lib/api/addresses";
import { changePasswordSchema, profileSchema } from "@/lib/schemas";
import { formatDate } from "@/lib/format";
import type { Address, AddressInput } from "@/lib/types";

type ProfileFormValues = z.infer<typeof profileSchema>;
type ChangePasswordValues = z.infer<typeof changePasswordSchema>;

export function ProfileCentreView() {
  return (
    <AccountShell
      title="Profile & security"
      subtitle="Update your personal details, manage your password, and review saved delivery addresses."
    >
      <div className="space-y-6">
        <ProfileInformationCard />
        <ChangePasswordCard />
        <SavedAddressesCard />
      </div>
    </AccountShell>
  );
}

function ProfileInformationCard() {
  const { user, refresh } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      full_name: user?.full_name ?? "",
      email: user?.email ?? "",
      phone: user?.phone ?? "",
    },
  });

  useEffect(() => {
    if (user && !serverError) {
      reset({
        full_name: user.full_name ?? "",
        email: user.email ?? "",
        phone: user.phone ?? "",
      });
    }
  }, [user, reset, serverError]);

  const save = useMutation({
    mutationFn: (v: ProfileFormValues) =>
      usersApi.updateProfile({
        full_name: v.full_name.trim(),
        email: v.email.trim().toLowerCase(),
        phone: v.phone?.trim() ? v.phone.trim() : null,
      }),
    onSuccess: async () => {
      setServerError(null);
      setSavedNotice("Your profile details have been updated.");
      toast.dismiss();
      toast.success("Profile updated");
      await refresh();
    },
    onError: (e: Error) => {
      setSavedNotice(null);
      const msg = e.message || "Could not update profile";
      setServerError(msg);
      toast.dismiss();
      toast.error(msg);
    },
  });

  const initials = getUserInitials(user?.full_name);

  return (
    <section
      aria-labelledby="profile-info-heading"
      className="rounded-xl border border-border/60 bg-card p-6 shadow-xs sm:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border/60 pb-5">
        <div className="flex items-center gap-4">
          <div
            aria-hidden="true"
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary/10 text-lg font-semibold text-primary"
          >
            {initials}
          </div>
          <div>
            <h2
              id="profile-info-heading"
              className="flex items-center gap-2 font-display text-lg font-semibold text-foreground"
            >
              <UserIcon className="h-4 w-4 text-primary" />
              <span>Profile information</span>
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Avatar uploads are not enabled; your initials are shown across your account.
            </p>
          </div>
        </div>
        {user?.role && (
          <PremiumBadge variant="secondary" size="sm">
            {user.role.toUpperCase()}
          </PremiumBadge>
        )}
      </div>

      {/* Read-only system-managed account metadata */}
      <dl className="mt-5 grid gap-3 rounded-lg border border-border/50 bg-muted/20 p-4 text-xs sm:grid-cols-3">
        <div>
          <dt className="font-medium text-muted-foreground">Account role</dt>
          <dd className="mt-0.5 font-semibold capitalize text-foreground">
            {user?.role ?? "customer"}
          </dd>
        </div>
        <div>
          <dt className="font-medium text-muted-foreground">Account status</dt>
          <dd className="mt-0.5 font-semibold capitalize text-foreground">
            {user?.status ?? "active"}
          </dd>
        </div>
        <div>
          <dt className="font-medium text-muted-foreground">Member since</dt>
          <dd className="mt-0.5 font-semibold text-foreground">
            {user?.created_at ? formatDate(user.created_at) : "—"}
          </dd>
        </div>
      </dl>

      {serverError && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{serverError}</span>
        </div>
      )}

      {savedNotice && !serverError && (
        <div
          role="status"
          className="mt-4 flex items-start gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-300"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      <form onSubmit={handleSubmit((v) => save.mutate(v))} className="mt-5 space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="profile-full-name">Full name</Label>
          <Input id="profile-full-name" {...register("full_name")} />
          {errors.full_name && (
            <p className="text-xs text-destructive">{errors.full_name.message}</p>
          )}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="profile-email">Email address</Label>
          <Input id="profile-email" type="email" {...register("email")} />
          {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="profile-phone">Phone number</Label>
          <Input
            id="profile-phone"
            type="tel"
            autoComplete="tel"
            placeholder="+91 98765 43210"
            {...register("phone")}
          />
          {errors.phone ? (
            <p className="text-xs text-destructive">{errors.phone.message}</p>
          ) : (
            <p className="text-[11px] text-muted-foreground">
              {user?.role === "seller"
                ? "Your personal account phone number (kept separate from your store contact phone and pickup addresses)."
                : "Used for your private account profile only. Never shown publicly or required to sign in."}
            </p>
          )}
        </div>
        <Button type="submit" disabled={save.isPending} className="min-h-[44px]">
          {save.isPending ? "Saving…" : "Save changes"}
        </Button>
      </form>
    </section>
  );
}

function ChangePasswordCard() {
  const [serverError, setServerError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      current_password: "",
      new_password: "",
      confirm_password: "",
    },
  });

  const change = useMutation({
    mutationFn: (v: ChangePasswordValues) =>
      authApi.changePassword({
        current_password: v.current_password,
        new_password: v.new_password,
      }),
    onSuccess: () => {
      setServerError(null);
      setSuccessNotice(
        "Password updated. Your current session remains active until your token expires; sign out if you are using a shared device.",
      );
      toast.dismiss();
      toast.success("Password updated");
      reset({
        current_password: "",
        new_password: "",
        confirm_password: "",
      });
    },
    onError: (e: Error) => {
      setSuccessNotice(null);
      const msg = e.message || "Could not update password";
      setServerError(msg);
      toast.dismiss();
      toast.error(msg);
    },
  });

  return (
    <section
      aria-labelledby="account-security-heading"
      className="rounded-xl border border-border/60 bg-card p-6 shadow-xs sm:p-8"
    >
      <div className="border-b border-border/60 pb-4">
        <h2
          id="account-security-heading"
          className="flex items-center gap-2 font-display text-lg font-semibold text-foreground"
        >
          <Shield className="h-4 w-4 text-primary" />
          <span>Account security</span>
        </h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Update your password. Use 8–128 characters different from your current password.
        </p>
      </div>

      {serverError && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{serverError}</span>
        </div>
      )}

      {successNotice && !serverError && (
        <div
          role="status"
          className="mt-4 flex items-start gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-300"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{successNotice}</span>
        </div>
      )}

      <form onSubmit={handleSubmit((v) => change.mutate(v))} className="mt-5 space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="current-password">Current password</Label>
          <Input
            id="current-password"
            type="password"
            autoComplete="current-password"
            {...register("current_password")}
          />
          {errors.current_password && (
            <p className="text-xs text-destructive">{errors.current_password.message}</p>
          )}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="new-password">New password</Label>
          <Input
            id="new-password"
            type="password"
            autoComplete="new-password"
            {...register("new_password")}
          />
          {errors.new_password && (
            <p className="text-xs text-destructive">{errors.new_password.message}</p>
          )}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="confirm-password">Confirm new password</Label>
          <Input
            id="confirm-password"
            type="password"
            autoComplete="new-password"
            {...register("confirm_password")}
          />
          {errors.confirm_password && (
            <p className="text-xs text-destructive">{errors.confirm_password.message}</p>
          )}
        </div>
        <Button type="submit" disabled={change.isPending} className="min-h-[44px] gap-2">
          <Lock className="h-4 w-4" />
          <span>{change.isPending ? "Updating…" : "Update password"}</span>
        </Button>
      </form>
    </section>
  );
}

const emptyAddressForm: AddressInput = {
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

function SavedAddressesCard() {
  const qc = useQueryClient();
  const addressesQuery = useQuery({
    queryKey: ["addresses"],
    queryFn: () => addressesApi.list(),
  });

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingAddress, setEditingAddress] = useState<Address | null>(null);
  const [formState, setFormState] = useState<AddressInput>(emptyAddressForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Address | null>(null);

  const addresses = addressesQuery.data ?? [];

  const openCreateDialog = () => {
    setEditingAddress(null);
    setFormState({
      ...emptyAddressForm,
      is_default: addresses.length === 0,
    });
    setFormError(null);
    setDialogOpen(true);
  };

  const openEditDialog = (addr: Address) => {
    setEditingAddress(addr);
    setFormState({
      label: addr.label ?? "",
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
    setFormError(null);
    setDialogOpen(true);
  };

  const invalidateAddressCaches = () => {
    qc.invalidateQueries({ queryKey: ["addresses"] });
    qc.invalidateQueries({ queryKey: ["checkout-quote"] });
  };

  const saveAddressMutation = useMutation({
    mutationFn: async () => {
      if (
        !formState.recipient_name.trim() ||
        !formState.line1.trim() ||
        !formState.city.trim() ||
        !formState.postal_code.trim() ||
        !formState.country.trim()
      ) {
        throw new Error(
          "Recipient name, street address, city, postal code, and country are required.",
        );
      }
      const payload: AddressInput = {
        label: formState.label?.trim() || undefined,
        recipient_name: formState.recipient_name.trim(),
        phone: formState.phone?.trim() || undefined,
        line1: formState.line1.trim(),
        line2: formState.line2?.trim() || undefined,
        city: formState.city.trim(),
        state: formState.state?.trim() || undefined,
        postal_code: formState.postal_code.trim(),
        country: formState.country.trim(),
        is_default: formState.is_default,
      };
      if (editingAddress) {
        return addressesApi.update(editingAddress.id, payload);
      }
      return addressesApi.create(payload);
    },
    onSuccess: () => {
      toast.dismiss();
      toast.success(editingAddress ? "Address updated" : "Address added");
      invalidateAddressCaches();
      setDialogOpen(false);
    },
    onError: (e: Error) => {
      const msg = e.message || "Could not save address";
      setFormError(msg);
      toast.dismiss();
      toast.error(msg);
    },
  });

  const setDefaultMutation = useMutation({
    mutationFn: (id: string) => addressesApi.setDefault(id),
    onSuccess: () => {
      toast.dismiss();
      toast.success("Default address updated");
      invalidateAddressCaches();
    },
    onError: (e: Error) => {
      toast.dismiss();
      toast.error(e.message || "Could not update default address");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => addressesApi.remove(id),
    onSuccess: () => {
      toast.dismiss();
      toast.success("Address removed");
      setDeleteTarget(null);
      invalidateAddressCaches();
    },
    onError: (e: Error) => {
      toast.dismiss();
      toast.error(e.message || "Could not remove address");
    },
  });

  const cannotDeleteDefault = !!deleteTarget?.is_default && addresses.length > 1;

  return (
    <section
      aria-labelledby="saved-addresses-heading"
      className="rounded-xl border border-border/60 bg-card p-6 shadow-xs sm:p-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-4">
        <div>
          <h2
            id="saved-addresses-heading"
            className="flex items-center gap-2 font-display text-lg font-semibold text-foreground"
          >
            <MapPin className="h-4 w-4 text-primary" />
            <span>Saved addresses</span>
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Used during checkout. Editing a saved address refreshes any active checkout quote.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={openCreateDialog}
          className="min-h-[44px] gap-1.5"
        >
          <Plus className="h-4 w-4" />
          <span>Add address</span>
        </Button>
      </div>

      {addressesQuery.isLoading ? (
        <div className="mt-5 space-y-3">
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-24 w-full rounded-xl" />
        </div>
      ) : addressesQuery.isError ? (
        <div
          role="alert"
          className="mt-5 flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-xs text-destructive"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>Could not load saved addresses. Please refresh and try again.</span>
        </div>
      ) : addresses.length === 0 ? (
        <div className="mt-5 rounded-xl border border-dashed border-border bg-muted/20 p-6 text-center text-sm text-muted-foreground">
          No saved addresses yet. Add your primary delivery address to speed up checkout.
        </div>
      ) : (
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {addresses.map((addr) => {
            const blockDelete = addr.is_default && addresses.length > 1;
            return (
              <div
                key={addr.id}
                className="flex flex-col justify-between rounded-xl border border-border/60 bg-muted/10 p-4 text-sm"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-foreground">{addr.recipient_name}</span>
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
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    {addr.line1}
                    {addr.line2 ? `, ${addr.line2}` : ""}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {addr.city}
                    {addr.state ? `, ${addr.state}` : ""} {addr.postal_code}, {addr.country}
                  </p>
                  {addr.phone && (
                    <p className="mt-1 text-xs text-muted-foreground">Phone: {addr.phone}</p>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border/50 pt-3">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => openEditDialog(addr)}
                    className="min-h-[44px] gap-1 text-xs"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>Edit</span>
                  </Button>
                  {!addr.is_default && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={setDefaultMutation.isPending}
                      onClick={() => setDefaultMutation.mutate(addr.id)}
                      className="min-h-[44px] gap-1 text-xs"
                    >
                      <Star className="h-3.5 w-3.5" />
                      <span>Set default</span>
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={blockDelete}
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
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Address Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingAddress ? "Edit address" : "Add delivery address"}</DialogTitle>
            <DialogDescription>
              {editingAddress
                ? "Updating a saved address invalidates any unsubmitted checkout quote."
                : "Save a delivery destination to your account address book."}
            </DialogDescription>
          </DialogHeader>

          {formError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="addr-label">Label (optional)</Label>
              <Input
                id="addr-label"
                value={formState.label ?? ""}
                onChange={(e) => setFormState((s) => ({ ...s, label: e.target.value }))}
                placeholder="Home, Office"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="addr-phone">Phone (optional)</Label>
              <Input
                id="addr-phone"
                value={formState.phone ?? ""}
                onChange={(e) => setFormState((s) => ({ ...s, phone: e.target.value }))}
                placeholder="9876543210"
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="addr-recipient">Recipient full name</Label>
              <Input
                id="addr-recipient"
                value={formState.recipient_name}
                onChange={(e) => setFormState((s) => ({ ...s, recipient_name: e.target.value }))}
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="addr-line1">Street address</Label>
              <Input
                id="addr-line1"
                value={formState.line1}
                onChange={(e) => setFormState((s) => ({ ...s, line1: e.target.value }))}
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="addr-line2">Apartment, suite, floor (optional)</Label>
              <Input
                id="addr-line2"
                value={formState.line2 ?? ""}
                onChange={(e) => setFormState((s) => ({ ...s, line2: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="addr-city">City</Label>
              <Input
                id="addr-city"
                value={formState.city}
                onChange={(e) => setFormState((s) => ({ ...s, city: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="addr-state">State / Province</Label>
              <Input
                id="addr-state"
                value={formState.state ?? ""}
                onChange={(e) => setFormState((s) => ({ ...s, state: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="addr-postal">Postal code</Label>
              <Input
                id="addr-postal"
                value={formState.postal_code}
                onChange={(e) => setFormState((s) => ({ ...s, postal_code: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="addr-country">Country</Label>
              <Input
                id="addr-country"
                value={formState.country}
                onChange={(e) => setFormState((s) => ({ ...s, country: e.target.value }))}
              />
            </div>
          </div>

          <DialogFooter className="mt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDialogOpen(false)}
              className="min-h-[44px]"
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={saveAddressMutation.isPending}
              onClick={() => saveAddressMutation.mutate()}
              className="min-h-[44px]"
            >
              {saveAddressMutation.isPending ? "Saving…" : "Save address"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Address Confirmation */}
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
                ? "This is your default delivery address. Please set another address as default before deleting it."
                : "This will remove the address from your address book. Existing order snapshots will not be affected."}
            </DialogDescription>
          </DialogHeader>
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
    </section>
  );
}
