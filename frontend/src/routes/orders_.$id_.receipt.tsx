import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import {
  ArrowLeft,
  Download,
  FileText,
  Package,
  Printer,
  Store,
  AlertCircle,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { RequireAuth } from "@/lib/auth/RequireAuth";
import { useAuth } from "@/lib/auth/AuthContext";
import { ordersApi, sellerOrdersApi } from "@/lib/api/orders";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { resolveImageUrl } from "@/lib/media";

export const Route = createFileRoute("/orders_/$id_/receipt")({
  component: () => (
    <RequireAuth>
      <OrderReceiptPage />
    </RequireAuth>
  ),
});

const statusLabel = (s: string) => s.replace(/_/g, " ");

function OrderReceiptPage() {
  const { id } = Route.useParams();
  const { user } = useAuth();
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    try {
      const { blob, filename } = await ordersApi.downloadReceiptPdf(id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success("Receipt PDF downloaded");
    } catch (err) {
      toast.error((err as Error).message || "Could not download receipt PDF");
    } finally {
      setDownloadingPdf(false);
    }
  };

  // Try buyer/admin full order endpoint first; if user is a seller viewing their own line items, fall back.
  const orderQuery = useQuery({
    queryKey: ["receipt-order", id, user?.role],
    queryFn: async () => {
      try {
        const order = await ordersApi.get(id);
        return { kind: "full" as const, order };
      } catch (err) {
        if (user?.role === "seller") {
          const sellerOrder = await sellerOrdersApi.get(id);
          return { kind: "seller" as const, order: sellerOrder };
        }
        throw err;
      }
    },
    retry: false,
  });

  if (orderQuery.isLoading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <Skeleton className="h-[600px] w-full rounded-2xl" />
      </div>
    );
  }

  if (orderQuery.isError || !orderQuery.data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F7F5F0] px-4 py-16 text-center">
        <div className="max-w-md rounded-2xl border border-border bg-card p-8 shadow-sm">
          <AlertCircle className="mx-auto h-10 w-10 text-destructive" />
          <h1 className="mt-4 font-display text-xl font-semibold">Receipt unavailable</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            This order receipt could not be found or you do not have permission to view it.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link to="/orders">
              <Button variant="outline" className="min-h-[44px]">
                Back to My Orders
              </Button>
            </Link>
            <Button onClick={() => orderQuery.refetch()} className="min-h-[44px]">
              Retry
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const isSellerScoped = orderQuery.data.kind === "seller";
  const o = orderQuery.data.order;
  const createdTs = o.created_at ? Math.floor(new Date(o.created_at).getTime() / 1000) : 0;
  const receiptNumber = `DEMO-RCPT-${o.id.slice(0, 8).toUpperCase()}-${createdTs}`;
  const fullOrder = orderQuery.data.kind === "full" ? orderQuery.data.order : null;
  const sellerOrder = orderQuery.data.kind === "seller" ? orderQuery.data.order : null;

  const subtotal = fullOrder ? fullOrder.subtotal : (sellerOrder?.seller_subtotal ?? 0);
  const discount = fullOrder ? fullOrder.discount_amount : 0;
  const tax = fullOrder ? fullOrder.tax_amount : 0;
  const shipping = fullOrder ? fullOrder.shipping_cost : 0;
  const grandTotal = fullOrder ? fullOrder.total_amount : (sellerOrder?.seller_subtotal ?? 0);

  return (
    <div className="min-h-screen overflow-x-clip bg-[#F7F5F0] px-3 py-6 sm:px-6 sm:py-10 print:min-h-0 print:bg-white print:p-0">
      <style>{`
        @media print {
          @page { margin: 14mm; size: auto; }
          body { background: #fff !important; }
          .receipt-no-print { display: none !important; }
          .receipt-sheet { box-shadow: none !important; border: 1px solid #cbd5e1 !important; border-radius: 0 !important; max-width: 100% !important; padding: 16px !important; }
        }
      `}</style>

      {/* Non-printing action bar */}
      <div className="receipt-no-print mx-auto mb-5 flex max-w-3xl flex-wrap items-center justify-between gap-3">
        <Link
          to={isSellerScoped ? "/seller/orders" : "/orders/$id"}
          params={isSellerScoped ? undefined : { id: o.id }}
          className="inline-flex min-h-[40px] items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{isSellerScoped ? "Back to Seller Orders" : "Back to Order Details"}</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            className="min-h-[40px] gap-1.5"
          >
            <Printer className="h-4 w-4" />
            <span>Print</span>
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={downloadingPdf}
            onClick={handleDownloadPdf}
            className="min-h-[40px] gap-1.5"
          >
            {downloadingPdf ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            <span>{downloadingPdf ? "Generating PDF…" : "Download PDF"}</span>
          </Button>
        </div>
      </div>

      {/* Printable receipt sheet */}
      <article className="receipt-sheet mx-auto max-w-3xl overflow-hidden rounded-2xl border border-border/80 bg-white p-5 text-slate-900 shadow-sm sm:p-8">
        {/* Honest Demo Disclosure */}
        <div className="mb-6 rounded-lg border border-dashed border-amber-500/70 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
          <strong>DEMO / SIMULATED ORDER RECEIPT:</strong> Generated from persisted ShopSphere
          records for demonstration purposes only. This is not a legally valid GST/tax invoice and
          no real payment was collected.
        </div>

        {/* Header */}
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <Store className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-xl font-bold tracking-tight text-slate-900">
                ShopSphere
              </h1>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                Marketplace {isSellerScoped ? "· Seller Line-Item Summary" : "· Order Receipt"}
              </p>
            </div>
          </div>
          <div className="min-w-0 text-left sm:text-right">
            <div className="flex items-center gap-1.5 sm:justify-end">
              <FileText className="h-4 w-4 text-slate-500 shrink-0" />
              <span className="font-mono text-xs font-semibold break-all">{receiptNumber}</span>
            </div>
            <p className="mt-1 text-xs text-slate-600">Placed: {formatDateTime(o.created_at)}</p>
          </div>
        </header>

        {/* Order & Customer Metadata */}
        <section className="mt-5 grid grid-cols-1 gap-4 border-b border-slate-200 pb-5 text-xs sm:grid-cols-2">
          <div className="min-w-0 space-y-1.5">
            <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Order Information
            </h2>
            <p className="break-all">
              <span className="font-semibold">Order ID:</span>{" "}
              <span className="font-mono">{o.id}</span>
            </p>
            <p className="capitalize">
              <span className="font-semibold">Order Status:</span> {statusLabel(o.order_status)}
            </p>
            {fullOrder && (
              <p className="capitalize">
                <span className="font-semibold">Payment Method:</span>{" "}
                {statusLabel(fullOrder.payment_method)} (Demo)
              </p>
            )}
            <p className="flex flex-wrap items-center gap-1.5 capitalize">
              <span className="font-semibold">Payment Status:</span>
              <Badge variant="outline" className="border-slate-300 text-[11px] text-slate-800">
                Simulated: {statusLabel(o.payment_status)}
              </Badge>
            </p>
          </div>

          <div className="min-w-0 space-y-1.5">
            <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Delivery Address
            </h2>
            {sellerOrder?.customer_name && (
              <p className="font-medium text-slate-900 break-words">{sellerOrder.customer_name}</p>
            )}
            {!sellerOrder?.customer_name && user?.full_name && !isSellerScoped && (
              <p className="font-medium text-slate-900 break-words">{user.full_name}</p>
            )}
            <p className="whitespace-pre-line break-words text-slate-700 leading-relaxed">
              {o.shipping_address}
            </p>
          </div>
        </section>

        {/* Line Items Table (contained horizontal scroll only on narrow screens) */}
        <section className="mt-5">
          <h2 className="mb-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Persisted Order Items
          </h2>
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full min-w-[440px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-3 py-2.5 font-semibold">Item</th>
                  <th className="px-3 py-2.5 text-center font-semibold">Qty</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Unit Price</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Line Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {o.items.map((item) => {
                  const img = resolveImageUrl(item.image_url);
                  const variantName = "variant_name" in item ? item.variant_name : null;
                  const variantSku = "variant_sku" in item ? item.variant_sku : null;
                  return (
                    <tr key={item.id}>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="h-10 w-10 shrink-0 overflow-hidden rounded border border-slate-200 bg-slate-50">
                            {img ? (
                              <img
                                src={img}
                                alt={item.product_name}
                                className="h-full w-full object-contain p-0.5"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-slate-400">
                                <Package className="h-4 w-4" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="font-medium text-slate-900 break-words">
                              {item.product_name}
                            </div>
                            {(variantName || variantSku) && (
                              <div className="text-[11px] text-slate-500 break-words">
                                {[variantName, variantSku ? `SKU: ${variantSku}` : null]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-center tabular-nums">{item.quantity}</td>
                      <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap">
                        {formatCurrency(item.price)}
                      </td>
                      <td className="px-3 py-3 text-right font-medium tabular-nums whitespace-nowrap">
                        {formatCurrency(item.price * item.quantity)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Totals */}
        <section className="mt-5 flex justify-end">
          <dl className="w-full space-y-1.5 text-xs sm:max-w-xs">
            <div className="flex justify-between gap-4 text-slate-600">
              <dt>{isSellerScoped ? "Seller Items Subtotal" : "Items Subtotal"}</dt>
              <dd className="tabular-nums font-medium text-slate-900">
                {formatCurrency(subtotal)}
              </dd>
            </div>
            {!isSellerScoped && discount > 0 && (
              <div className="flex justify-between gap-4 text-emerald-700">
                <dt>Coupon Discount</dt>
                <dd className="tabular-nums font-medium">−{formatCurrency(discount)}</dd>
              </div>
            )}
            {!isSellerScoped && (
              <>
                <div className="flex justify-between gap-4 text-slate-600">
                  <dt>Estimated Tax</dt>
                  <dd className="tabular-nums font-medium text-slate-900">{formatCurrency(tax)}</dd>
                </div>
                <div className="flex justify-between gap-4 text-slate-600">
                  <dt>
                    Shipping
                    {fullOrder?.shipping_method
                      ? ` (${statusLabel(fullOrder.shipping_method)})`
                      : ""}
                  </dt>
                  <dd className="tabular-nums font-medium text-slate-900">
                    {formatCurrency(shipping)}
                  </dd>
                </div>
              </>
            )}
            <div className="flex justify-between gap-4 border-t border-slate-300 pt-2.5 text-sm font-bold text-slate-900">
              <dt>{isSellerScoped ? "Seller Subtotal" : "Order Total"}</dt>
              <dd className="tabular-nums">{formatCurrency(grandTotal)}</dd>
            </div>
            <p className="pt-1 text-right text-[11px] text-slate-500">
              Currency: INR · Historical persisted snapshot
            </p>
          </dl>
        </section>

        <footer className="mt-8 border-t border-slate-200 pt-4 text-center text-[11px] text-slate-500">
          ShopSphere Marketplace · Persisted historical order snapshot · Demo / Simulated receipt.
        </footer>
      </article>
    </div>
  );
}
