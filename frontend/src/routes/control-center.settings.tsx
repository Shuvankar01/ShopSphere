import { createFileRoute } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { CalendarDays, KeyRound, Mail, Phone, ShieldCheck, UserRound } from "lucide-react";
import { toast } from "sonner";
import type { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/lib/auth/AuthContext";
import { authApi } from "@/lib/api/auth";
import { usersApi } from "@/lib/api/users";
import { formatDate } from "@/lib/format";
import { changePasswordSchema, profileSchema } from "@/lib/schemas";

export const Route = createFileRoute("/control-center/settings")({
  component: AdminSettings,
});

type ProfileValues = z.infer<typeof profileSchema>;
type PasswordValues = z.infer<typeof changePasswordSchema>;

function AdminSettings() {
  const { user, refresh } = useAuth();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      full_name: user?.full_name ?? "",
      email: user?.email ?? "",
      phone: user?.phone ?? "",
    },
  });

  useEffect(() => {
    if (user) {
      reset({
        full_name: user.full_name ?? "",
        email: user.email ?? "",
        phone: user.phone ?? "",
      });
    }
  }, [user, reset]);

  const saveProfile = useMutation({
    mutationFn: (values: ProfileValues) =>
      usersApi.updateProfile({
        full_name: values.full_name.trim(),
        email: values.email.trim().toLowerCase(),
        phone: values.phone?.trim() ? values.phone.trim() : null,
      }),
    onSuccess: async () => {
      toast.success("Administrator profile updated");
      await refresh();
    },
    onError: (error: Error) => toast.error(error.message || "Could not update profile"),
  });

  return (
    <div className="mx-auto max-w-4xl">
      <div>
        <h1 className="font-display text-3xl font-semibold">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage your administrator profile and account security. Changes are saved to the platform
          database.
        </p>
      </div>

      <div className="mt-6 rounded-2xl border border-border/60 bg-card p-5">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary text-lg font-semibold text-primary-foreground">
            {(user?.full_name ?? "A")
              .split(/\s+/)
              .filter(Boolean)
              .slice(0, 2)
              .map((part) => part.charAt(0).toUpperCase())
              .join("")}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-xl font-semibold">{user?.full_name}</h2>
              <Badge variant="outline" className="gap-1">
                <ShieldCheck className="h-3 w-3 text-accent" /> Administrator
              </Badge>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <Mail className="h-3.5 w-3.5" /> {user?.email}
              </span>
              {user?.phone && (
                <span className="inline-flex items-center gap-1">
                  <Phone className="h-3.5 w-3.5" /> {user.phone}
                </span>
              )}
              {user?.created_at && (
                <span className="inline-flex items-center gap-1">
                  <CalendarDays className="h-3.5 w-3.5" /> Joined {formatDate(user.created_at)}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <form
          onSubmit={handleSubmit((values) => saveProfile.mutate(values))}
          className="space-y-4 rounded-2xl border border-border/60 bg-card p-6"
        >
          <div className="flex items-center gap-2">
            <UserRound className="h-5 w-5 text-accent" />
            <div>
              <h2 className="font-display text-lg font-semibold">Profile</h2>
              <p className="text-xs text-muted-foreground">Shown in the admin console.</p>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="admin-full-name">Full name</Label>
            <Input id="admin-full-name" {...register("full_name")} />
            {errors.full_name && (
              <p className="text-xs text-destructive">{errors.full_name.message}</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="admin-email">Email</Label>
            <Input id="admin-email" type="email" {...register("email")} />
            {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="admin-phone">Phone number</Label>
            <Input
              id="admin-phone"
              type="tel"
              autoComplete="tel"
              placeholder="+91 98765 43210"
              {...register("phone")}
            />
            {errors.phone && <p className="text-xs text-destructive">{errors.phone.message}</p>}
          </div>
          <Button type="submit" disabled={saveProfile.isPending}>
            {saveProfile.isPending ? "Saving…" : "Save profile"}
          </Button>
        </form>

        <ChangePasswordCard />
      </div>

      <div className="mt-6 rounded-2xl border border-border/60 bg-card p-6">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-accent" />
          <h2 className="font-display text-lg font-semibold">Session and access</h2>
        </div>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          <div className="rounded-xl bg-muted/40 p-3">
            <dt className="text-xs uppercase tracking-wider text-muted-foreground">Role</dt>
            <dd className="mt-1 font-medium capitalize">{user?.role}</dd>
          </div>
          <div className="rounded-xl bg-muted/40 p-3">
            <dt className="text-xs uppercase tracking-wider text-muted-foreground">Account ID</dt>
            <dd className="mt-1 truncate font-mono text-xs">{user?.id}</dd>
          </div>
          <div className="rounded-xl bg-muted/40 p-3">
            <dt className="text-xs uppercase tracking-wider text-muted-foreground">
              Sign-in method
            </dt>
            <dd className="mt-1 font-medium">Email + password (JWT session)</dd>
          </div>
          <div className="rounded-xl bg-muted/40 p-3">
            <dt className="text-xs uppercase tracking-wider text-muted-foreground">
              Admin API access
            </dt>
            <dd className="mt-1 font-medium">Enforced server-side</dd>
          </div>
        </dl>
        <p className="mt-4 text-xs text-muted-foreground">
          Use “Secure sign out” in the console header to end this session on this device. Payment
          and refund actions in this environment remain simulated.
        </p>
      </div>
    </div>
  );
}

function ChangePasswordCard() {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<PasswordValues>({ resolver: zodResolver(changePasswordSchema) });

  const changePassword = useMutation({
    mutationFn: (values: PasswordValues) => authApi.changePassword(values),
    onSuccess: () => {
      toast.success("Password updated");
      reset();
    },
    onError: (error: Error) => toast.error(error.message || "Could not update password"),
  });

  return (
    <form
      onSubmit={handleSubmit((values) => changePassword.mutate(values))}
      className="space-y-4 rounded-2xl border border-border/60 bg-card p-6"
    >
      <div className="flex items-center gap-2">
        <KeyRound className="h-5 w-5 text-accent" />
        <div>
          <h2 className="font-display text-lg font-semibold">Change password</h2>
          <p className="text-xs text-muted-foreground">
            Confirm your current password, then choose a new one.
          </p>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="admin-current-password">Current password</Label>
        <Input
          id="admin-current-password"
          type="password"
          autoComplete="current-password"
          {...register("current_password")}
        />
        {errors.current_password && (
          <p className="text-xs text-destructive">{errors.current_password.message}</p>
        )}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="admin-new-password">New password</Label>
        <Input
          id="admin-new-password"
          type="password"
          autoComplete="new-password"
          {...register("new_password")}
        />
        {errors.new_password && (
          <p className="text-xs text-destructive">{errors.new_password.message}</p>
        )}
      </div>
      <Button type="submit" disabled={changePassword.isPending}>
        {changePassword.isPending ? "Updating…" : "Update password"}
      </Button>
    </form>
  );
}
