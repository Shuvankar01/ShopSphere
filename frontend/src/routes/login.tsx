import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { toast } from "sonner";
import type { z } from "zod";
import { Lock, Mail, Eye, EyeOff, Clock, AlertTriangle, LogOut, Store } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useQueryClient } from "@tanstack/react-query";
import { loginSchema } from "@/lib/schemas";
import { useAuth } from "@/lib/auth/AuthContext";
import { resolvePostLoginPath } from "@/lib/auth/roleHome";
import { cartApi } from "@/lib/api/cart";
import { clearBuyNowIntent, readBuyNowIntent } from "@/lib/buyNow";
import type { User } from "@/lib/types";

interface Search {
  redirect?: string;
}

export const Route = createFileRoute("/login")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    redirect: typeof s.redirect === "string" ? s.redirect : undefined,
  }),
  component: LoginPage,
});

function LoginPage() {
  const { login, logout } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { redirect } = Route.useSearch();
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [sellerStatusUser, setSellerStatusUser] = useState<User | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: z.infer<typeof loginSchema>) => {
    setLoading(true);
    try {
      const user = await login(values.email.trim().toLowerCase(), values.password);

      // Resume guest Buy Now intent if present for customers/shoppers.
      const buyNowIntent = readBuyNowIntent();
      if (buyNowIntent && (!redirect || redirect === buyNowIntent.return_to)) {
        clearBuyNowIntent();
        try {
          await cartApi.buyNow(
            buyNowIntent.product_id,
            buyNowIntent.quantity,
            buyNowIntent.variant_id ?? null,
          );
          await queryClient.invalidateQueries({ queryKey: ["cart"] });
          toast.success("Welcome back");
          navigate({ to: "/checkout", replace: true });
          return;
        } catch (err) {
          toast.error((err as Error).message || "Could not resume Buy now. Please try again.");
          navigate({ to: buyNowIntent.return_to, replace: true });
          return;
        }
      }

      // Surface explicit seller application status when user is not yet approved as seller
      // and is not explicitly following a shopper redirect (e.g. /checkout, /cart).
      const isShopperRedirect =
        !!redirect &&
        redirect.startsWith("/") &&
        !redirect.startsWith("//") &&
        !redirect.startsWith("/seller") &&
        !redirect.startsWith("/control-center") &&
        !redirect.startsWith("/admin") &&
        redirect !== "/dashboard";

      if (
        user.role === "customer" &&
        !isShopperRedirect &&
        (user.seller_application_status === "pending" ||
          user.seller_application_status === "rejected")
      ) {
        setSellerStatusUser(user);
        return;
      }

      toast.success("Welcome back");
      navigate({ to: resolvePostLoginPath(user.role, redirect), replace: true });
    } catch (e) {
      toast.error((e as Error).message || "Invalid credentials");
    } finally {
      setLoading(false);
    }
  };

  if (sellerStatusUser) {
    const isPending = sellerStatusUser.seller_application_status === "pending";
    return (
      <AppShell>
        <div className="mx-auto flex min-h-[70vh] max-w-lg flex-col justify-center px-4 py-12">
          <div className="rounded-2xl border border-border/70 bg-card p-6 sm:p-8 shadow-sm">
            <div className="flex items-center gap-3">
              <div
                className={
                  isPending
                    ? "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300"
                    : "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-destructive/15 text-destructive"
                }
              >
                {isPending ? <Clock className="h-5 w-5" /> : <AlertTriangle className="h-5 w-5" />}
              </div>
              <div className="min-w-0">
                <h1 className="font-display text-xl font-semibold">
                  {isPending
                    ? "Seller Application Under Review"
                    : "Seller Application Not Approved"}
                </h1>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <Badge
                    variant={isPending ? "outline" : "destructive"}
                    className={
                      isPending
                        ? "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                        : undefined
                    }
                  >
                    {isPending ? "PENDING REVIEW" : "REJECTED"}
                  </Badge>
                  {sellerStatusUser.seller_application_store_name && (
                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <Store className="h-3.5 w-3.5" />
                      {sellerStatusUser.seller_application_store_name}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <p className="mt-5 text-sm leading-relaxed text-muted-foreground">
              {isPending
                ? "Your seller application is under review. You can access your Seller Dashboard once an administrator approves your account."
                : "Your seller application was rejected and Seller Dashboard access remains restricted."}
            </p>

            {!isPending && sellerStatusUser.seller_application_reason && (
              <div className="mt-4 rounded-xl border border-destructive/30 bg-destructive/10 p-3.5 text-xs text-destructive">
                <span className="font-semibold">Administrator note:</span>{" "}
                {sellerStatusUser.seller_application_reason}
              </div>
            )}

            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
              <Button asChild className="min-h-[44px] flex-1">
                <Link to="/seller/apply">
                  {isPending ? "View Application Status" : "Review or Reapply"}
                </Link>
              </Button>
              {!isPending && (
                <Button asChild variant="outline" className="min-h-[44px] flex-1">
                  <Link to="/support/tickets">Contact Support</Link>
                </Button>
              )}
              <Button asChild variant="outline" className="min-h-[44px]">
                <Link to="/">Continue Shopping</Link>
              </Button>
            </div>

            <div className="mt-5 border-t border-border/60 pt-4 flex items-center justify-between text-xs text-muted-foreground">
              <span className="truncate">{sellerStatusUser.email}</span>
              <button
                type="button"
                onClick={() => {
                  logout();
                  setSellerStatusUser(null);
                }}
                className="inline-flex items-center gap-1.5 font-medium text-destructive hover:underline cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </div>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="mx-auto flex min-h-[70vh] max-w-md flex-col justify-center px-4 py-12">
        <div className="mb-4 flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs">
            <Lock className="h-5 w-5" />
          </div>
          <h1 className="font-display text-3xl font-semibold tracking-tight">Sign in</h1>
        </div>
        <p className="text-sm text-muted-foreground">
          Sign in with your ShopSphere email and password.
        </p>

        <form onSubmit={handleSubmit(onSubmit)} className="mt-8 space-y-5" noValidate>
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Label htmlFor="email">Email</Label>
              <Mail className="ml-auto h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
            </div>
            <Input id="email" type="email" autoComplete="email" {...register("email")} />
            {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Label htmlFor="password">Password</Label>
              <Lock className="ml-auto h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
            </div>
            <div className="relative">
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                className="pr-10"
                {...register("password")}
              />
              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {errors.password && (
              <p className="text-xs text-destructive">{errors.password.message}</p>
            )}
          </div>

          <Button type="submit" className="w-full min-h-[44px]" disabled={loading}>
            {loading ? "Signing in…" : "Sign in"}
          </Button>
        </form>

        <div className="mt-8 space-y-2 text-center text-sm text-muted-foreground">
          <p>
            New here?{" "}
            <Link
              to="/register"
              search={{ redirect }}
              className="font-medium text-primary hover:underline"
            >
              Create an account
            </Link>
          </p>
          <p className="text-xs">
            Interested in selling?{" "}
            <Link to="/seller/apply" className="font-medium text-primary hover:underline">
              Become a Seller
            </Link>
          </p>
        </div>
      </div>
    </AppShell>
  );
}
