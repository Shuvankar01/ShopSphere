import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, useMemo, useEffect } from "react";
import { toast } from "sonner";
import type { z } from "zod";
import {
  CreditCard,
  MapPin,
  Package,
  ShieldCheck,
  Truck,
  Plus,
  AlertCircle,
  Clock,
  Sparkles,
  RefreshCw,
  ShoppingBag,
  Tag,
  X,
  BookmarkCheck,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { PremiumBadge, PremiumSectionHeader } from "@/components/ui/premium";
import { RequireAuth } from "@/lib/auth/RequireAuth";
import { useCart } from "@/hooks/useCart";
import { ordersApi } from "@/lib/api/orders";
import { paymentsApi } from "@/lib/api/payments";
import { addressesApi } from "@/lib/api/addresses";
import { shippingApi } from "@/lib/api/shipping";
import { cartApi } from "@/lib/api/cart";
import { checkoutSchema } from "@/lib/schemas";
import { formatCurrency } from "@/lib/format";
import { resolveImageUrl } from "@/lib/media";
import type { Address } from "@/lib/types";

export const Route = createFileRoute("/checkout")({
  component: () => (
    <RequireAuth>
      <CheckoutPage />
    </RequireAuth>
  ),
});

type FormValues = z.infer<typeof checkoutSchema>;

type PaymentOutcome = "success" | "failure" | "cancel";

export function CheckoutPage() {
  const cart = useCart();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [selectedAddressId, setSelectedAddressId] = useState<string>("manual");
  const [hasInitializedAddress, setHasInitializedAddress] = useState<boolean>(false);
  const [shippingMethod, setShippingMethod] = useState<string>("standard");
  const [simulationOutcome, setSimulationOutcome] = useState<PaymentOutcome>("success");
  const [duplicateLock, setDuplicateLock] = useState<boolean>(false);
  const [saveToBook, setSaveToBook] = useState<boolean>(false);
  const [couponInput, setCouponInput] = useState<string>("");
  const [ambiguousSubmissionNotice, setAmbiguousSubmissionNotice] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: { payment_method: "card", country: "India" },
  });

  const addressesQuery = useQuery({
    queryKey: ["addresses"],
    queryFn: () => addressesApi.list(),
  });

  const shippingMethodsQuery = useQuery({
    queryKey: ["shipping-methods"],
    queryFn: () => shippingApi.list(),
  });

  // Deterministic Cart Fingerprint: changes on item addition, removal, quantity, or price changes
  const cartFingerprint = useMemo(() => {
    if (!cart.data?.items) return "";
    return cart.data.items
      .map(
        (i) => `${i.id}:${i.product_id}:${i.variant_id ?? ""}:${i.quantity}:${i.unit_price ?? ""}`,
      )
      .sort()
      .join("|");
  }, [cart.data?.items]);

  const fullNameVal = watch("full_name");
  const addressLineVal = watch("address_line");
  const addressLine2Val = watch("address_line2");
  const postalCode = watch("postal_code");
  const countryVal = watch("country");
  const cityVal = watch("city");
  const stateVal = watch("state");

  // Deterministic Destination Fingerprint: changes on address selection or manual field edits
  const addressFingerprint = useMemo(() => {
    if (selectedAddressId !== "manual") {
      const saved = addressesQuery.data?.find((a) => a.id === selectedAddressId);
      if (saved) {
        return `saved:${saved.id}:${saved.recipient_name}:${saved.line1}:${saved.line2 ?? ""}:${saved.city}:${saved.state ?? ""}:${saved.postal_code}:${saved.country}`;
      }
      return `addr:${selectedAddressId}`;
    }
    return `manual:${fullNameVal || ""}:${addressLineVal || ""}:${addressLine2Val || ""}:${cityVal || ""}:${stateVal || ""}:${postalCode || ""}:${countryVal || ""}`;
  }, [
    selectedAddressId,
    addressesQuery.data,
    fullNameVal,
    addressLineVal,
    addressLine2Val,
    postalCode,
    countryVal,
    cityVal,
    stateVal,
  ]);

  // Reactive Quote Query with zero staleTime and deterministic composite key
  const quoteQuery = useQuery({
    queryKey: [
      "checkout-quote",
      shippingMethod,
      addressFingerprint,
      cart.data?.coupon_code ?? "",
      cartFingerprint,
    ],
    queryFn: () =>
      ordersApi.quote({
        shipping_method: shippingMethod,
        shipping_address_id: selectedAddressId !== "manual" ? selectedAddressId : undefined,
        shipping_address:
          selectedAddressId === "manual"
            ? `${fullNameVal || ""}, ${addressLineVal || ""}, ${addressLine2Val || ""}, ${cityVal || ""}, ${stateVal || ""}, ${postalCode || ""}, ${countryVal || "India"}`
            : undefined,
        recipient_name: selectedAddressId === "manual" ? fullNameVal : undefined,
        line1: selectedAddressId === "manual" ? addressLineVal : undefined,
        line2: selectedAddressId === "manual" ? addressLine2Val || undefined : undefined,
        postal_code: selectedAddressId === "manual" ? postalCode : undefined,
        country: selectedAddressId === "manual" ? countryVal : undefined,
        city: selectedAddressId === "manual" ? cityVal : undefined,
        state: selectedAddressId === "manual" ? stateVal || undefined : undefined,
      }),
    enabled: !!cart.data && cart.data.items.length > 0,
    staleTime: 0,
  });

  const addresses = useMemo(() => addressesQuery.data || [], [addressesQuery.data]);

  // Pre-fill form once when saved addresses first load
  useEffect(() => {
    if (!hasInitializedAddress && addresses.length > 0 && selectedAddressId === "manual") {
      const def = addresses.find((a) => a.is_default) || addresses[0];
      if (def) {
        setSelectedAddressId(def.id);
        setValue("full_name", def.recipient_name);
        setValue("address_line", def.line1);
        setValue("address_line2", def.line2 || "");
        setValue("city", def.city);
        setValue("state", def.state || "");
        setValue("postal_code", def.postal_code);
        setValue("country", def.country);
      }
      setHasInitializedAddress(true);
    }
  }, [addresses, selectedAddressId, hasInitializedAddress, setValue]);

  const handleSelectSavedAddress = (addr: Address) => {
    setSelectedAddressId(addr.id);
    setValue("full_name", addr.recipient_name);
    setValue("address_line", addr.line1);
    setValue("address_line2", addr.line2 || "");
    setValue("city", addr.city);
    setValue("state", addr.state || "");
    setValue("postal_code", addr.postal_code);
    setValue("country", addr.country);
  };

  const handleManualAddressSelect = () => {
    setSelectedAddressId("manual");
    reset({
      full_name: "",
      address_line: "",
      address_line2: "",
      city: "",
      state: "",
      postal_code: "",
      country: "India",
      payment_method: watch("payment_method"),
    });
  };

  const saveAddressMutation = useMutation({
    mutationFn: async () => {
      const name = watch("full_name");
      const line = watch("address_line");
      const line2 = watch("address_line2");
      const city = watch("city");
      const state = watch("state");
      const postal = watch("postal_code");
      const country = watch("country") || "India";
      if (!name || !line || !city || !postal) {
        throw new Error("Please complete the address form fields first");
      }
      return addressesApi.create({
        recipient_name: name,
        line1: line,
        line2: line2 || undefined,
        city,
        state: state || undefined,
        postal_code: postal,
        country,
      });
    },
    onSuccess: (newAddr) => {
      toast.dismiss();
      toast.success("Address saved to your address book");
      qc.invalidateQueries({ queryKey: ["addresses"] });
      setSelectedAddressId(newAddr.id);
    },
    onError: (e: Error) => {
      toast.dismiss();
      toast.error(e.message);
    },
  });

  const applyCouponMutation = useMutation({
    mutationFn: () => cartApi.applyCoupon(couponInput.trim()),
    onSuccess: () => {
      toast.dismiss();
      toast.success("Coupon applied");
      setCouponInput("");
      qc.invalidateQueries({ queryKey: ["cart"] });
      qc.invalidateQueries({ queryKey: ["checkout-quote"] });
    },
    onError: (e: Error) => {
      toast.dismiss();
      toast.error(e.message);
    },
  });

  const removeCouponMutation = useMutation({
    mutationFn: () => cartApi.removeCoupon(),
    onSuccess: () => {
      toast.dismiss();
      toast.info("Coupon removed");
      qc.invalidateQueries({ queryKey: ["cart"] });
      qc.invalidateQueries({ queryKey: ["checkout-quote"] });
    },
    onError: (e: Error) => {
      toast.dismiss();
      toast.error(e.message);
    },
  });

  // Group items by seller
  const sellerGroups = useMemo(() => {
    if (!cart.data?.items) return [];
    const groups: Record<string, { sellerName: string; items: typeof cart.data.items }> = {};
    for (const item of cart.data.items) {
      const sellerKey = item.product.seller_id || "direct";
      const sellerName = item.product.seller_id
        ? `Seller #${item.product.seller_id.slice(0, 8)}`
        : "ShopSphere Direct";
      if (!groups[sellerKey]) {
        groups[sellerKey] = { sellerName, items: [] };
      }
      groups[sellerKey].items.push(item);
    }
    return Object.values(groups);
  }, [cart]);

  const placeOrder = useMutation({
    mutationFn: async (v: FormValues) => {
      if (duplicateLock) {
        throw new Error("Order submission is already processing");
      }
      if (!quoteQuery.data || !quoteQuery.data.quote_id || !quoteQuery.data.quote_id.trim()) {
        throw new Error("Authoritative pricing quote identity is missing");
      }
      setDuplicateLock(true);
      setAmbiguousSubmissionNotice(null);

      const quote = quoteQuery.data;
      const isSaved = selectedAddressId && selectedAddressId !== "manual";

      // If user opted to save manual address to their address book
      if (!isSaved && saveToBook) {
        try {
          await addressesApi.create({
            recipient_name: v.full_name,
            line1: v.address_line,
            line2: v.address_line2 || undefined,
            city: v.city,
            state: v.state || undefined,
            postal_code: v.postal_code,
            country: v.country,
          });
          qc.invalidateQueries({ queryKey: ["addresses"] });
        } catch {
          // Non-blocking: continue checkout even if address-book save fails
        }
      }

      const createPayload = {
        ...(isSaved
          ? { shipping_address_id: selectedAddressId }
          : {
              shipping_address: `${v.full_name}, ${v.address_line}${v.address_line2 ? `, ${v.address_line2}` : ""}, ${v.city}${v.state ? `, ${v.state}` : ""}, ${v.postal_code}, ${v.country}`,
              recipient_name: v.full_name,
              line1: v.address_line,
              line2: v.address_line2 || undefined,
              city: v.city,
              state: v.state || undefined,
              postal_code: v.postal_code,
              country: v.country,
            }),
        shipping_method: shippingMethod,
        payment_method: v.payment_method,
        expected_total: quote.total_amount,
        quote_id: quote.quote_id,
      };

      // Atomic order creation on backend (recomputes totals, reserves stock, validates expected_total)
      const order = await ordersApi.create(createPayload);

      // Phase 1: create DEMO payment transaction record
      const payment = await paymentsApi.create({
        order_id: order.id,
        payment_method: v.payment_method,
      });

      // Phase 2: complete DEMO payment simulation outcome
      if (v.payment_method === "cod") {
        return { order, outcome: "pending" };
      }

      await paymentsApi.complete(payment.transaction_id, simulationOutcome);
      return { order, outcome: simulationOutcome };
    },
    onSuccess: ({ order, outcome }) => {
      toast.dismiss();
      qc.invalidateQueries({ queryKey: ["cart"] });
      qc.invalidateQueries({ queryKey: ["orders"] });

      if (outcome === "success") {
        toast.success("Demo order placed & simulated payment confirmed!");
      } else if (outcome === "cancel") {
        toast.info("Demo payment was cancelled. Order remains unpaid.");
      } else if (outcome === "failure") {
        toast.warning("Demo payment failed. You can retry from your order page.");
      } else {
        toast.success("Demo Cash on Delivery order recorded!");
      }

      navigate({ to: "/orders/$id", params: { id: order.id } });
    },
    onError: (e: Error) => {
      setDuplicateLock(false);
      toast.dismiss();
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["cart"] });
      const msg = e.message || "Could not complete checkout";
      const isAmbiguousNetworkOrConsumed =
        /failed to fetch|network|timeout|aborted|502|503|504|cart is empty/i.test(msg);
      if (isAmbiguousNetworkOrConsumed) {
        const guidance =
          "We could not confirm the final status of your order submission, or your cart was already processed. Please check your Recent Orders before retrying.";
        setAmbiguousSubmissionNotice(guidance);
        toast.warning(guidance);
      } else {
        toast.error(msg);
      }
      quoteQuery.refetch();
    },
  });

  if (!cart.data || cart.data.items.length === 0) {
    return (
      <AppShell>
        <div className="mx-auto max-w-2xl px-4 py-20 text-center">
          <div className="flex items-center justify-center gap-2 mb-4">
            <ShoppingBag className="h-10 w-10 text-muted-foreground/60" />
          </div>
          <h1 className="font-display text-2xl font-semibold">Your cart is empty</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Add items to your cart before proceeding to checkout.
          </p>
          <Link to="/products">
            <Button className="mt-6">Discover Products</Button>
          </Link>
        </div>
      </AppShell>
    );
  }

  const quote = quoteQuery.data;
  const isRefreshingQuote = quoteQuery.isFetching && !quoteQuery.isLoading;
  const isQuoteExpired = !!quote?.expires_at && new Date(quote.expires_at).getTime() < Date.now();

  const isSubmitDisabled =
    placeOrder.isPending ||
    duplicateLock ||
    quoteQuery.isLoading ||
    quoteQuery.isFetching ||
    quoteQuery.isError ||
    isQuoteExpired ||
    !quote;

  return (
    <AppShell>
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
        <PremiumSectionHeader
          title="Checkout"
          subtitle="Review shipping destination, delivery options, and select simulated payment"
        />

        {/* Prominent DEMO / SIMULATED banner */}
        <div className="mt-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-900 dark:text-amber-200 flex items-start gap-3">
          <AlertCircle className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
          <div>
            <span className="font-semibold uppercase tracking-wider text-xs">
              ShopSphere Demo Marketplace — Simulation Notice:
            </span>
            <p className="mt-0.5 text-xs text-amber-800 dark:text-amber-300">
              Transactions, card processing, and carrier tracking on ShopSphere are strictly
              simulated for demonstration and automated testing. No real bank accounts, credit
              cards, or actual couriers are engaged. Do not submit sensitive financial credentials.
            </p>
          </div>
        </div>

        {ambiguousSubmissionNotice && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-blue-500/40 bg-blue-500/10 p-4 text-sm text-blue-900 dark:text-blue-200 flex items-start justify-between gap-3"
          >
            <div className="flex items-start gap-3">
              <AlertCircle className="h-5 w-5 shrink-0 text-blue-600 dark:text-blue-400 mt-0.5" />
              <div>
                <p className="font-semibold text-xs uppercase tracking-wider">
                  Order Status Check Recommended
                </p>
                <p className="mt-0.5 text-xs">{ambiguousSubmissionNotice}</p>
              </div>
            </div>
            <Link to="/orders">
              <Button type="button" size="sm" variant="outline" className="shrink-0">
                View Recent Orders
              </Button>
            </Link>
          </div>
        )}

        <form
          onSubmit={handleSubmit((v) => placeOrder.mutate(v))}
          className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[1fr_390px]"
        >
          <div className="min-w-0 space-y-8">
            {/* Delivery Address Section */}
            <div className="rounded-xl border border-border/60 bg-card p-6 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-display text-lg font-semibold flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-primary" /> Delivery address
                </h2>
                {addresses.length > 0 && (
                  <Button
                    type="button"
                    variant={selectedAddressId === "manual" ? "secondary" : "ghost"}
                    size="sm"
                    onClick={handleManualAddressSelect}
                    className="text-xs"
                  >
                    <Plus className="h-3.5 w-3.5 mr-1" /> New Address
                  </Button>
                )}
              </div>

              {/* Saved Address Cards */}
              {addresses.length > 0 && (
                <div className="mb-6 grid gap-3 sm:grid-cols-2">
                  {addresses.map((addr) => {
                    const isSelected = selectedAddressId === addr.id;
                    return (
                      <div
                        key={addr.id}
                        onClick={() => handleSelectSavedAddress(addr)}
                        className={`cursor-pointer rounded-lg border p-3.5 text-xs transition-all ${
                          isSelected
                            ? "border-primary bg-primary/5 ring-1 ring-primary shadow-xs"
                            : "border-border/70 hover:border-border bg-card"
                        }`}
                      >
                        <div className="flex items-center justify-between font-semibold text-foreground">
                          <span>{addr.recipient_name}</span>
                          {addr.is_default && (
                            <PremiumBadge variant="secondary" size="sm">
                              Default
                            </PremiumBadge>
                          )}
                        </div>
                        <p className="mt-1 text-muted-foreground truncate">{addr.line1}</p>
                        {addr.line2 && (
                          <p className="text-muted-foreground truncate">{addr.line2}</p>
                        )}
                        <p className="text-muted-foreground">
                          {addr.city}, {addr.state || ""} {addr.postal_code}
                        </p>
                        <p className="mt-1 text-muted-foreground font-mono">{addr.country}</p>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Address details section */}
              <div className="pt-2 border-t border-border/40">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      {selectedAddressId === "manual"
                        ? "Manual address entry"
                        : "Saved address preview"}
                    </span>
                    <PremiumBadge
                      variant={selectedAddressId === "manual" ? "secondary" : "outline"}
                      size="sm"
                    >
                      {selectedAddressId === "manual" ? "Editable destination" : "Read-only"}
                    </PremiumBadge>
                  </div>
                  {selectedAddressId === "manual" && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => saveAddressMutation.mutate()}
                      disabled={saveAddressMutation.isPending}
                      className="h-7 text-xs gap-1"
                    >
                      <BookmarkCheck className="h-3.5 w-3.5" /> Save to address book
                    </Button>
                  )}
                </div>

                <div
                  className={`grid gap-4 sm:grid-cols-2 rounded-lg p-4 transition-all ${
                    selectedAddressId === "manual"
                      ? "border border-primary/40 bg-card shadow-2xs"
                      : "border border-border/50 bg-muted/20"
                  }`}
                >
                  <div className="sm:col-span-2 space-y-1.5">
                    <Label className="text-xs">Recipient full name</Label>
                    <Input
                      {...register("full_name")}
                      readOnly={selectedAddressId !== "manual"}
                      className={selectedAddressId !== "manual" ? "bg-muted/40 cursor-default" : ""}
                      placeholder="e.g. Jane Doe"
                    />
                    {errors.full_name && (
                      <p className="text-xs text-destructive">{errors.full_name.message}</p>
                    )}
                  </div>
                  <div className="sm:col-span-2 space-y-1.5">
                    <Label className="text-xs">Street address</Label>
                    <Input
                      {...register("address_line")}
                      readOnly={selectedAddressId !== "manual"}
                      className={selectedAddressId !== "manual" ? "bg-muted/40 cursor-default" : ""}
                      placeholder="e.g. 123 MG Road"
                    />
                    {errors.address_line && (
                      <p className="text-xs text-destructive">{errors.address_line.message}</p>
                    )}
                  </div>
                  <div className="sm:col-span-2 space-y-1.5">
                    <Label className="text-xs">Apartment, suite, floor (optional)</Label>
                    <Input
                      {...register("address_line2")}
                      readOnly={selectedAddressId !== "manual"}
                      className={selectedAddressId !== "manual" ? "bg-muted/40 cursor-default" : ""}
                      placeholder="e.g. Apt 4B"
                    />
                    {errors.address_line2 && (
                      <p className="text-xs text-destructive">{errors.address_line2.message}</p>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">City</Label>
                    <Input
                      {...register("city")}
                      readOnly={selectedAddressId !== "manual"}
                      className={selectedAddressId !== "manual" ? "bg-muted/40 cursor-default" : ""}
                      placeholder="e.g. Mumbai"
                    />
                    {errors.city && (
                      <p className="text-xs text-destructive">{errors.city.message}</p>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">State / Province (optional)</Label>
                    <Input
                      {...register("state")}
                      readOnly={selectedAddressId !== "manual"}
                      className={selectedAddressId !== "manual" ? "bg-muted/40 cursor-default" : ""}
                      placeholder="e.g. Maharashtra"
                    />
                    {errors.state && (
                      <p className="text-xs text-destructive">{errors.state.message}</p>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Postal code</Label>
                    <Input
                      {...register("postal_code")}
                      readOnly={selectedAddressId !== "manual"}
                      className={selectedAddressId !== "manual" ? "bg-muted/40 cursor-default" : ""}
                      placeholder="e.g. 400001"
                    />
                    {errors.postal_code && (
                      <p className="text-xs text-destructive">{errors.postal_code.message}</p>
                    )}
                  </div>
                  <div className="sm:col-span-2 space-y-1.5">
                    <Label className="text-xs">Country</Label>
                    <Input
                      {...register("country")}
                      readOnly={selectedAddressId !== "manual"}
                      className={selectedAddressId !== "manual" ? "bg-muted/40 cursor-default" : ""}
                      placeholder="e.g. India"
                    />
                    {errors.country && (
                      <p className="text-xs text-destructive">{errors.country.message}</p>
                    )}
                  </div>

                  {selectedAddressId === "manual" && (
                    <div className="sm:col-span-2 flex items-center gap-2 pt-1">
                      <input
                        type="checkbox"
                        id="saveToBookCheck"
                        checked={saveToBook}
                        onChange={(e) => setSaveToBook(e.target.checked)}
                        className="rounded border-input text-primary focus:ring-primary h-4 w-4"
                      />
                      <label
                        htmlFor="saveToBookCheck"
                        className="text-xs text-muted-foreground cursor-pointer"
                      >
                        Save this address to my account address book on checkout
                      </label>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Delivery Method Selection */}
            <div className="rounded-xl border border-border/60 bg-card p-6 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-display text-lg font-semibold flex items-center gap-2">
                  <Truck className="h-4 w-4 text-primary" /> Delivery option
                </h2>
                <span className="text-xs text-muted-foreground">Fixed marketplace rates</span>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                {(
                  shippingMethodsQuery.data || [
                    {
                      code: "standard",
                      name: "Standard Delivery",
                      charge: 39,
                      description: "Estimated delivery: 4–7 business days",
                    },
                    {
                      code: "express",
                      name: "Express Delivery",
                      charge: 89,
                      description: "Estimated delivery: 1–2 business days",
                    },
                    {
                      code: "priority",
                      name: "Priority Delivery",
                      charge: 149,
                      description: "Estimated delivery: 0–1 business days",
                    },
                  ]
                ).map((m) => {
                  const isSelected = shippingMethod === m.code;
                  return (
                    <div
                      key={m.code}
                      onClick={() => setShippingMethod(m.code)}
                      className={`cursor-pointer rounded-lg border p-4 text-xs transition-all ${
                        isSelected
                          ? "border-primary bg-primary/5 ring-1 ring-primary shadow-xs"
                          : "border-border/70 hover:border-border bg-card"
                      }`}
                    >
                      <div className="flex items-center justify-between font-semibold text-foreground">
                        <span>{m.name}</span>
                        <span>{formatCurrency(m.charge)}</span>
                      </div>
                      <p className="mt-2 text-muted-foreground leading-relaxed">{m.description}</p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Payment Method & Simulation Control */}
            <div className="rounded-xl border border-border/60 bg-card p-6 shadow-xs space-y-5">
              <div>
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-semibold flex items-center gap-2">
                    <CreditCard className="h-4 w-4 text-primary" /> Demo payment channel
                  </h2>
                  <PremiumBadge variant="outline" size="sm">
                    Simulated Sandbox
                  </PremiumBadge>
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Choose your test payment instrument. No genuine financial transactions occur.
                </p>
              </div>

              <div className="space-y-1.5">
                <Select
                  value={watch("payment_method")}
                  onValueChange={(v) =>
                    setValue("payment_method", v as FormValues["payment_method"])
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="card">
                      <div className="flex items-center gap-2">
                        <CreditCard className="h-4 w-4 text-muted-foreground" />
                        <span>Simulated Card Payment (Sandbox Testing)</span>
                      </div>
                    </SelectItem>
                    <SelectItem value="cod">
                      <div className="flex items-center gap-2">
                        <Truck className="h-4 w-4 text-muted-foreground" />
                        <span>Simulated Cash on Delivery (COD)</span>
                      </div>
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {watch("payment_method") === "card" && (
                <div className="rounded-lg border border-border/60 bg-muted/20 p-4">
                  <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Simulation Outcome Choice (Sandbox Verification)
                  </Label>
                  <p className="text-xs text-muted-foreground mb-3">
                    Choose how the backend demo payment provider should simulate this transaction:
                  </p>
                  <RadioGroup
                    value={simulationOutcome}
                    onValueChange={(v) => setSimulationOutcome(v as PaymentOutcome)}
                    className="grid gap-2 sm:grid-cols-3"
                  >
                    <div className="flex items-center space-x-2 rounded border border-border/60 bg-card p-2.5">
                      <RadioGroupItem value="success" id="outcome-success" />
                      <Label
                        htmlFor="outcome-success"
                        className="text-xs font-medium cursor-pointer"
                      >
                        Simulated success
                      </Label>
                    </div>
                    <div className="flex items-center space-x-2 rounded border border-border/60 bg-card p-2.5">
                      <RadioGroupItem value="failure" id="outcome-failure" />
                      <Label
                        htmlFor="outcome-failure"
                        className="text-xs font-medium cursor-pointer"
                      >
                        Failure (Declined)
                      </Label>
                    </div>
                    <div className="flex items-center space-x-2 rounded border border-border/60 bg-card p-2.5">
                      <RadioGroupItem value="cancel" id="outcome-cancel" />
                      <Label
                        htmlFor="outcome-cancel"
                        className="text-xs font-medium cursor-pointer"
                      >
                        Cancel (Abandoned)
                      </Label>
                    </div>
                  </RadioGroup>
                </div>
              )}
            </div>

            {/* Seller Grouping Review */}
            <div className="rounded-xl border border-border/60 bg-card p-6 shadow-xs">
              <h2 className="font-display text-lg font-semibold flex items-center gap-2 mb-2">
                <Package className="h-4 w-4 text-primary" /> Seller fulfillment overview
              </h2>
              <p className="text-xs text-muted-foreground mb-4">
                Items are fulfilled by independent authorized marketplace sellers:
              </p>

              <div className="space-y-4">
                {sellerGroups.map((group, idx) => (
                  <div key={idx} className="rounded-lg border border-border/60 p-4 bg-muted/10">
                    <div className="flex items-center justify-between border-b border-border/50 pb-2 mb-3">
                      <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                        <Sparkles className="h-3 w-3 text-secondary" /> Seller: {group.sellerName}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {group.items.length} item{group.items.length > 1 ? "s" : ""}
                      </span>
                    </div>
                    <div className="space-y-2">
                      {group.items.map((i) => {
                        const img = i.product.image_url || i.product.images?.[0]?.url;
                        const itemPrice =
                          i.unit_price ?? i.variant?.price_override ?? i.product.price;
                        return (
                          <div
                            key={i.id}
                            className="flex items-center justify-between text-xs py-1.5"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="h-9 w-9 rounded-md overflow-hidden bg-muted shrink-0 border border-border/40">
                                {img ? (
                                  <img
                                    src={resolveImageUrl(img)}
                                    alt={i.product.name}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <div className="h-full w-full flex items-center justify-center text-muted-foreground">
                                    <Package className="h-4 w-4" />
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0">
                                <span className="truncate block max-w-[220px] text-foreground font-medium">
                                  {i.product.name}
                                </span>
                                {i.variant && (
                                  <span className="block text-[11px] text-muted-foreground">
                                    Option: {i.variant.name}{" "}
                                    {i.variant.sku ? `(${i.variant.sku})` : ""}
                                  </span>
                                )}
                              </div>
                              <span className="text-muted-foreground font-mono">
                                × {i.quantity}
                              </span>
                            </div>
                            <span className="font-semibold shrink-0">
                              {formatCurrency(itemPrice * i.quantity)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Column: Authoritative Pricing Summary & Submission */}
          <aside className="h-fit min-w-0 rounded-xl border border-border/60 bg-card p-6 shadow-sm sticky top-20 space-y-4">
            <div className="flex items-center justify-between border-b border-border/50 pb-3">
              <h2 className="font-display text-lg font-semibold">Order Summary</h2>
              {isRefreshingQuote ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary/15 px-2.5 py-1 text-[11px] font-medium text-secondary animate-pulse">
                  <RefreshCw className="h-3 w-3 animate-spin" /> Updating…
                </span>
              ) : (
                <PremiumBadge variant="secondary" size="sm">
                  Order summary
                </PremiumBadge>
              )}
            </div>

            {/* Coupon field directly on Checkout */}
            {cart.data.coupon_code ? (
              <div className="flex items-center justify-between rounded-lg border border-secondary/40 bg-secondary/10 px-3 py-2 text-xs">
                <span className="flex items-center gap-1.5 font-medium text-foreground">
                  <Tag className="h-3.5 w-3.5 text-secondary" /> Coupon: {cart.data.coupon_code}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 text-muted-foreground hover:text-foreground"
                  onClick={() => removeCouponMutation.mutate()}
                  disabled={removeCouponMutation.isPending}
                  aria-label="Remove coupon"
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
            ) : (
              <div className="space-y-1.5 pt-1">
                <Label className="text-xs font-medium text-muted-foreground">
                  Apply promo coupon
                </Label>
                <div className="flex gap-2">
                  <Input
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value)}
                    placeholder="Coupon code"
                    className="text-xs uppercase flex-1 h-8"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => applyCouponMutation.mutate()}
                    disabled={applyCouponMutation.isPending || !couponInput.trim()}
                    className="h-8 px-2.5 text-xs"
                  >
                    Apply
                  </Button>
                </div>
              </div>
            )}

            <div className="space-y-2.5 text-xs pt-1">
              <div className="flex justify-between text-muted-foreground">
                <span>Items Subtotal</span>
                <span className="font-medium text-foreground">
                  {quote
                    ? formatCurrency(quote.subtotal)
                    : quoteQuery.isLoading
                      ? "Calculating…"
                      : formatCurrency(cart.data.subtotal)}
                </span>
              </div>

              {(quote?.discount_amount ?? cart.data.discount_amount ?? 0) > 0 && (
                <div className="flex justify-between text-secondary font-medium">
                  <span>Coupon {quote?.coupon_code || cart.data.coupon_code || "Applied"}</span>
                  <span>
                    −{formatCurrency(quote?.discount_amount ?? cart.data.discount_amount ?? 0)}
                  </span>
                </div>
              )}

              <div className="flex justify-between text-muted-foreground">
                <span>Estimated Tax</span>
                <span className="font-medium text-foreground">
                  {quote
                    ? formatCurrency(quote.tax_amount)
                    : quoteQuery.isLoading
                      ? "Calculating…"
                      : "—"}
                </span>
              </div>

              <div className="flex justify-between text-muted-foreground">
                <span>Shipping ({quote?.shipping_method_name || "Delivery"})</span>
                <span className="font-medium text-foreground">
                  {quote
                    ? formatCurrency(quote.shipping_cost)
                    : quoteQuery.isLoading
                      ? "Calculating…"
                      : formatCurrency(39)}
                </span>
              </div>

              {quote?.estimated_delivery && (
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground bg-muted/40 p-2.5 rounded-lg border border-border/40">
                  <Clock className="h-3.5 w-3.5 text-primary shrink-0" />
                  <span>Est. delivery: {quote.estimated_delivery}</span>
                </div>
              )}

              <div className="mt-3 flex justify-between border-t border-border/60 pt-3 text-base font-semibold text-foreground">
                <span>Grand Total</span>
                <span>
                  {quote
                    ? formatCurrency(quote.total_amount)
                    : quoteQuery.isLoading
                      ? "Calculating…"
                      : "—"}
                </span>
              </div>
            </div>

            {quoteQuery.isError && (
              <div className="mt-3 rounded-lg border border-destructive/40 bg-destructive/10 p-2.5 text-xs text-destructive flex items-center justify-between">
                <span>Failed to compute live quote.</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-6 text-[10px]"
                  onClick={() => quoteQuery.refetch()}
                >
                  Retry
                </Button>
              </div>
            )}

            <div className="rounded-lg border border-border/60 bg-muted/20 p-3">
              <div className="flex items-center gap-2 mb-1">
                <ShieldCheck className="h-4 w-4 text-secondary shrink-0" />
                <span className="text-xs font-medium text-foreground">
                  Server-verified totals & inventory
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                Order totals and stock allocations are verified atomically by PostgreSQL. Your
                reviewed quote is locked against unexpected price fluctuations.
              </p>
            </div>

            <Button type="submit" className="mt-4 w-full" size="lg" disabled={isSubmitDisabled}>
              {placeOrder.isPending || duplicateLock
                ? "Securing demo order…"
                : isQuoteExpired
                  ? "Quote expired — Refreshing…"
                  : isRefreshingQuote
                    ? "Updating price quote…"
                    : quoteQuery.isLoading
                      ? "Calculating order quote…"
                      : quote
                        ? `Place Demo Order · ${formatCurrency(quote.total_amount)}`
                        : "Quote unavailable"}
            </Button>
          </aside>
        </form>
      </div>
    </AppShell>
  );
}
