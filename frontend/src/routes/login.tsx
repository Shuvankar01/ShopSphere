import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { z } from "zod";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { loginSchema } from "@/lib/schemas";
import { useAuth } from "@/lib/auth/AuthContext";
import { resolvePostLoginPath } from "@/lib/auth/roleHome";
import { cartApi } from "@/lib/api/cart";
import { clearBuyNowIntent, readBuyNowIntent } from "@/lib/buyNow";

interface Search {
  redirect?: string;
}

export const Route = createFileRoute("/login")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    redirect: typeof s.redirect === "string" ? s.redirect : undefined,
  }),
  component: LoginPage,
});

type FormValues = z.infer<typeof loginSchema>;

function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { redirect } = Route.useSearch();
  const [loading, setLoading] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(loginSchema) });

  const onSubmit = async (values: FormValues) => {
    setLoading(true);
    try {
      const user = await login(values.email, values.password);
      toast.success("Welcome back");

      // A guest tapped "Buy now": replay the exact cart action, then go to
      // checkout instead of dropping them somewhere generic. Admin and seller
      // accounts are never routed into the customer checkout flow.
      const intent = readBuyNowIntent();
      if (intent && user.role === "customer") {
        try {
          await cartApi.buyNow(intent.product_id, intent.quantity);
          clearBuyNowIntent();
          qc.invalidateQueries({ queryKey: ["cart"] });
          navigate({ to: "/checkout", replace: true });
          return;
        } catch (e) {
          clearBuyNowIntent();
          toast.error((e as Error).message || "Could not resume Buy now");
          navigate({ to: intent.return_to, replace: true });
          return;
        }
      }
      if (intent) clearBuyNowIntent();

      // Role is read from the verified login response. A redirect query param
      // is honoured only when it belongs to that role's area; otherwise each
      // role lands on its canonical home (admin → /control-center).
      navigate({ to: resolvePostLoginPath(user.role, redirect), replace: true });
    } catch (e) {
      toast.error((e as Error).message || "Invalid credentials");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto flex min-h-[70vh] max-w-md flex-col justify-center px-4 py-12">
        <h1 className="font-display text-3xl font-semibold">Sign in</h1>
        <p className="mt-1 text-sm text-muted-foreground">Welcome back to ShopSphere.</p>
        <form onSubmit={handleSubmit(onSubmit)} className="mt-8 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" autoComplete="email" {...register("email")} />
            {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              {...register("password")}
            />
            {errors.password && (
              <p className="text-xs text-destructive">{errors.password.message}</p>
            )}
          </div>
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "Signing in…" : "Sign in"}
          </Button>
        </form>
        <p className="mt-6 text-center text-sm text-muted-foreground">
          New here?{" "}
          <Link
            to="/register"
            search={{ redirect }}
            className="font-medium text-accent hover:underline"
          >
            Create an account
          </Link>
        </p>
      </div>
    </AppShell>
  );
}
