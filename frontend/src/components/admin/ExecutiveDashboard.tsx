import { useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  BadgeIndianRupee,
  BarChart3,
  Boxes,
  CalendarDays,
  Clock,
  CreditCard,
  Package,
  PackageX,
  RotateCcw,
  ShoppingCart,
  Store,
  Ticket,
  TrendingUp,
  UserCheck,
  UserMinus,
  Users,
  Wallet,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { adminApi } from "@/lib/api/admin";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/format";
import type { AdminAnalytics, AnalyticsGranularity } from "@/lib/types";
import { cn } from "@/lib/utils";

type Preset = "7d" | "30d" | "90d" | "12m" | "custom";

const PRESETS: { key: Exclude<Preset, "custom">; label: string }[] = [
  { key: "7d", label: "7 days" },
  { key: "30d", label: "30 days" },
  { key: "90d", label: "90 days" },
  { key: "12m", label: "12 months" },
];

const GRANULARITIES: { key: AnalyticsGranularity; label: string }[] = [
  { key: "day", label: "Daily" },
  { key: "week", label: "Weekly" },
  { key: "month", label: "Monthly" },
];

const CHART_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
];

const tooltipStyle = {
  background: "var(--card)",
  border: "1px solid var(--border)",
  borderRadius: 12,
  color: "var(--foreground)",
};

const tickStyle = { fill: "var(--muted-foreground)", fontSize: 11 };

function isoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function resolvePreset(preset: Exclude<Preset, "custom">): {
  start: string;
  end: string;
  granularity: AnalyticsGranularity;
} {
  const today = new Date();
  const end = isoDate(today);

  if (preset === "7d") {
    const start = new Date(today);
    start.setDate(today.getDate() - 6);
    return { start: isoDate(start), end, granularity: "day" };
  }
  if (preset === "90d") {
    const start = new Date(today);
    start.setDate(today.getDate() - 89);
    return { start: isoDate(start), end, granularity: "week" };
  }
  if (preset === "12m") {
    const start = new Date(today.getFullYear(), today.getMonth() - 11, 1);
    return { start: isoDate(start), end, granularity: "month" };
  }
  const start = new Date(today);
  start.setDate(today.getDate() - 29);
  return { start: isoDate(start), end, granularity: "day" };
}

function compactCurrency(value: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(Number.isFinite(value) ? value : 0);
}

function statusLabel(value: string): string {
  return value.replace(/_/g, " ");
}

function SectionHeading({ title, description }: { title: string; description?: string }) {
  return (
    <div>
      <h2 className="font-display text-lg font-semibold">{title}</h2>
      {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
    </div>
  );
}

type Tone = "accent" | "emerald" | "amber" | "rose" | "muted";

const TONE_CLASSES: Record<Tone, string> = {
  accent: "bg-accent/10 text-accent",
  emerald: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  amber: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  rose: "bg-rose-500/10 text-rose-600 dark:text-rose-400",
  muted: "bg-muted text-muted-foreground",
};

function KpiCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "muted",
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  icon: typeof ShoppingCart;
  tone?: Tone;
}) {
  return (
    <div className="rounded-2xl border border-border/60 bg-card p-5">
      <div
        className={cn("flex h-8 w-8 items-center justify-center rounded-lg", TONE_CLASSES[tone])}
      >
        <Icon className="h-4 w-4" />
      </div>
      <div className="mt-3 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
        {label}
      </div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
      {hint && <p className="mt-1 text-xs leading-snug text-muted-foreground">{hint}</p>}
    </div>
  );
}

function ChartCard({
  title,
  subtitle,
  className,
  children,
}: {
  title: string;
  subtitle?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn("rounded-2xl border border-border/60 bg-card p-5", className)}>
      <div>
        <h3 className="font-display text-base font-semibold">{title}</h3>
        {subtitle && <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>}
      </div>
      <div className="mt-4 h-64">{children}</div>
    </section>
  );
}

function EmptyChart({ message }: { message: string }) {
  return (
    <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-border/60 px-4 text-center text-sm text-muted-foreground">
      {message}
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, index) => (
          <Skeleton key={index} className="h-32 rounded-2xl" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Skeleton className="h-80 rounded-2xl lg:col-span-2" />
        <Skeleton className="h-80 rounded-2xl" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-80 rounded-2xl" />
        <Skeleton className="h-80 rounded-2xl" />
      </div>
    </div>
  );
}

export function ExecutiveDashboard() {
  const initial = useMemo(() => resolvePreset("30d"), []);
  const [preset, setPreset] = useState<Preset>("30d");
  const [startDate, setStartDate] = useState(initial.start);
  const [endDate, setEndDate] = useState(initial.end);
  const [granularity, setGranularity] = useState<AnalyticsGranularity>(initial.granularity);

  const rangeValid = Boolean(startDate && endDate && startDate <= endDate);

  const analytics = useQuery({
    queryKey: ["admin-analytics", startDate, endDate, granularity],
    queryFn: () => adminApi.analytics({ startDate, endDate, granularity }),
    enabled: rangeValid,
    staleTime: 60_000,
    retry: 1,
  });

  const applyPreset = (next: Exclude<Preset, "custom">) => {
    const resolved = resolvePreset(next);
    setPreset(next);
    setStartDate(resolved.start);
    setEndDate(resolved.end);
    setGranularity(resolved.granularity);
  };

  const data = analytics.data;

  return (
    <div className="mx-auto max-w-\[1400px\] space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="gap-1.5">
              <BarChart3 className="h-3.5 w-3.5 text-accent" /> Live database metrics
            </Badge>
            <Badge variant="secondary">Admin only</Badge>
          </div>
          <h1 className="mt-2 font-display text-3xl font-semibold">Executive overview</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Marketplace performance from persisted PostgreSQL records. GMV is merchandise value
            before discounts, tax and shipping — it is not revenue or profit.
          </p>
        </div>
        <div className="text-left sm:text-right">
          <Badge variant="outline" className="gap-1.5">
            <CalendarDays className="h-3.5 w-3.5" /> {data?.range.label ?? "Select a range"}
          </Badge>
          {analytics.dataUpdatedAt > 0 && (
            <p className="mt-1 text-[11px] text-muted-foreground">
              Updated {formatDateTime(new Date(analytics.dataUpdatedAt).toISOString())}
            </p>
          )}
        </div>
      </header>

      <section className="rounded-2xl border border-border/60 bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <div className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Quick range
            </div>
            <div className="flex flex-wrap gap-1.5">
              {PRESETS.map((item) => (
                <Button
                  key={item.key}
                  type="button"
                  size="sm"
                  variant={preset === item.key ? "default" : "outline"}
                  onClick={() => applyPreset(item.key)}
                >
                  {item.label}
                </Button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="analytics-start"
              className="mb-1.5 block text-[11px] font-medium uppercase tracking-wider text-muted-foreground"
            >
              From
            </label>
            <input
              id="analytics-start"
              type="date"
              value={startDate}
              max={endDate || undefined}
              onChange={(event) => {
                setPreset("custom");
                setStartDate(event.target.value);
              }}
              className="h-9 rounded-lg border border-border/70 bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            />
          </div>

          <div>
            <label
              htmlFor="analytics-end"
              className="mb-1.5 block text-[11px] font-medium uppercase tracking-wider text-muted-foreground"
            >
              To
            </label>
            <input
              id="analytics-end"
              type="date"
              value={endDate}
              min={startDate || undefined}
              onChange={(event) => {
                setPreset("custom");
                setEndDate(event.target.value);
              }}
              className="h-9 rounded-lg border border-border/70 bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            />
          </div>

          <div>
            <div className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Group by
            </div>
            <div className="inline-flex rounded-lg border border-border/70 p-0.5">
              {GRANULARITIES.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setGranularity(item.key)}
                  className={cn(
                    "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                    granularity === item.key
                      ? "bg-accent/10 text-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {!rangeValid && (
          <p className="mt-3 flex items-center gap-1.5 text-sm text-destructive">
            <AlertTriangle className="h-4 w-4" /> The start date must be on or before the end date.
          </p>
        )}
      </section>

      {analytics.isLoading ? (
        <DashboardSkeleton />
      ) : analytics.isError ? (
        <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-6">
          <div className="flex items-center gap-2 font-medium text-destructive">
            <AlertTriangle className="h-5 w-5" /> Could not load analytics
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {analytics.error instanceof Error
              ? analytics.error.message
              : "The analytics endpoint did not respond."}
          </p>
          <Button className="mt-4" size="sm" variant="outline" onClick={() => analytics.refetch()}>
            Try again
          </Button>
        </div>
      ) : data ? (
        <DashboardContent data={data} />
      ) : null}
    </div>
  );
}

function DashboardContent({ data }: { data: AdminAnalytics }) {
  const statusData = data.status_distribution.map((slice) => ({
    ...slice,
    label: statusLabel(slice.status),
  }));

  const netTrend = data.order_trends.map((point) => ({
    ...point,
    net_completed_sales: Math.max(point.completed_revenue - point.refunds, 0),
  }));

  return (
    <div className="space-y-8">
      {data.orders.total === 0 && (
        <div className="rounded-2xl border border-dashed border-border/70 bg-card p-6 text-center">
          <Package className="mx-auto h-8 w-8 text-muted-foreground" />
          <h2 className="mt-3 font-display text-lg font-semibold">No orders in this range</h2>
          <p className="mx-auto mt-1 max-w-xl text-sm text-muted-foreground">
            No orders were created for the selected dates, so order and sales KPIs stay at zero and
            their charts stay empty — no placeholder data is generated. Account and catalog counts
            still reflect the current database state.
          </p>
        </div>
      )}

      <section className="space-y-3">
        <SectionHeading
          title="Revenue and sales"
          description="Gross merchandise value, billed order value, discounts, refunds and completed sales."
        />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            label="GMV"
            value={formatCurrency(data.money.gmv)}
            hint="Merchandise value before discounts, tax and shipping."
            icon={ShoppingCart}
            tone="accent"
          />
          <KpiCard
            label="Gross order value"
            value={formatCurrency(data.money.gross_order_value)}
            hint="Billed order totals after discounts, including tax and shipping."
            icon={Wallet}
            tone="muted"
          />
          <KpiCard
            label="Discounts"
            value={formatCurrency(data.money.discounts)}
            hint="Order-level discounts on non-cancelled orders."
            icon={Ticket}
            tone="amber"
          />
          <KpiCard
            label="Refunds"
            value={formatCurrency(data.money.refunds)}
            hint="Completed refunds created in the selected range."
            icon={RotateCcw}
            tone="rose"
          />
          <KpiCard
            label="Completed revenue"
            value={formatCurrency(data.money.completed_revenue)}
            hint="Delivered, paid orders measured as subtotal minus discount."
            icon={BadgeIndianRupee}
            tone="emerald"
          />
          <KpiCard
            label="Net completed sales"
            value={formatCurrency(data.money.net_completed_sales)}
            hint="Completed revenue minus completed refunds on delivered orders."
            icon={TrendingUp}
            tone="emerald"
          />
          <KpiCard
            label="Average order value"
            value={formatCurrency(data.money.average_order_value)}
            hint="Gross order value divided by non-cancelled orders in range."
            icon={BarChart3}
            tone="muted"
          />
          <KpiCard
            label="Returns awaiting review"
            value={data.orders.return_requests_awaiting_review.toLocaleString("en-IN")}
            hint="Current moderation queue (not limited to the selected range)."
            icon={Clock}
            tone="amber"
          />
        </div>
      </section>

      <section className="space-y-3">
        <SectionHeading
          title="Orders, accounts and catalog"
          description="Operational counts for the selected window plus current account and inventory state."
        />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            label="Orders in range"
            value={data.orders.total.toLocaleString("en-IN")}
            hint="Every order created in the selected dates."
            icon={ShoppingCart}
            tone="accent"
          />
          <KpiCard
            label="Pending"
            value={data.orders.pending.toLocaleString("en-IN")}
            hint="Awaiting confirmation."
            icon={Clock}
            tone="amber"
          />
          <KpiCard
            label="Processing"
            value={data.orders.processing.toLocaleString("en-IN")}
            hint="Being prepared for fulfilment."
            icon={Package}
            tone="amber"
          />
          <KpiCard
            label="Shipped"
            value={data.orders.shipped.toLocaleString("en-IN")}
            hint="In transit with the carrier."
            icon={CreditCard}
            tone="accent"
          />
          <KpiCard
            label="Delivered"
            value={data.orders.delivered.toLocaleString("en-IN")}
            hint="Completed deliveries in range."
            icon={UserCheck}
            tone="emerald"
          />
          <KpiCard
            label="Cancelled"
            value={data.orders.cancelled.toLocaleString("en-IN")}
            hint="Excluded from GMV and completed sales."
            icon={PackageX}
            tone="rose"
          />
          <KpiCard
            label="Total registered users"
            value={data.accounts.total_users.toLocaleString("en-IN")}
            hint={`${data.accounts.new_customers + data.accounts.new_sellers} registrations in range.`}
            icon={Users}
            tone="accent"
          />
          <KpiCard
            label="Customers"
            value={data.accounts.customers.toLocaleString("en-IN")}
            hint={`${data.accounts.new_customers} new customers in range.`}
            icon={Users}
            tone="muted"
          />
          <KpiCard
            label="Active sellers"
            value={data.accounts.active_sellers.toLocaleString("en-IN")}
            hint={`${data.accounts.sellers} total sellers · ${data.accounts.new_sellers} new in range.`}
            icon={Store}
            tone="emerald"
          />
          <KpiCard
            label="Deactivated accounts"
            value={data.accounts.deactivated_accounts.toLocaleString("en-IN")}
            hint={`${data.accounts.deactivated_customers} customers · ${data.accounts.deactivated_sellers} sellers.`}
            icon={UserMinus}
            tone="rose"
          />
          <KpiCard
            label="Total products"
            value={data.catalog.total_products.toLocaleString("en-IN")}
            hint={`${data.catalog.active_products} active · ${data.catalog.disabled_products} disabled.`}
            icon={Boxes}
            tone="accent"
          />
          <KpiCard
            label="Active products"
            value={data.catalog.active_products.toLocaleString("en-IN")}
            hint="Visible in the storefront."
            icon={Package}
            tone="emerald"
          />
          <KpiCard
            label="Disabled products"
            value={data.catalog.disabled_products.toLocaleString("en-IN")}
            hint="Soft-deactivated listings."
            icon={PackageX}
            tone="muted"
          />
          <KpiCard
            label="Low stock"
            value={data.catalog.low_stock_products.toLocaleString("en-IN")}
            hint="Available stock is above zero but at or below the threshold."
            icon={AlertTriangle}
            tone="amber"
          />
          <KpiCard
            label="Out of stock"
            value={data.catalog.out_of_stock_products.toLocaleString("en-IN")}
            hint="No available units to sell."
            icon={PackageX}
            tone="rose"
          />
        </div>
      </section>

      <section className="rounded-2xl border border-border/60 bg-card p-5">
        <details>
          <summary className="cursor-pointer text-sm font-medium">
            How these metrics are calculated
          </summary>
          <dl className="mt-3 grid gap-3 text-xs text-muted-foreground md:grid-cols-2">
            <div>
              <dt className="font-medium text-foreground">GMV</dt>
              <dd>{data.definitions.gmv}</dd>
            </div>
            <div>
              <dt className="font-medium text-foreground">Gross order value</dt>
              <dd>{data.definitions.gross_order_value}</dd>
            </div>
            <div>
              <dt className="font-medium text-foreground">Discounts</dt>
              <dd>{data.definitions.discounts}</dd>
            </div>
            <div>
              <dt className="font-medium text-foreground">Refunds</dt>
              <dd>{data.definitions.refunds}</dd>
            </div>
            <div>
              <dt className="font-medium text-foreground">Completed revenue</dt>
              <dd>{data.definitions.completed_revenue}</dd>
            </div>
            <div>
              <dt className="font-medium text-foreground">Net completed sales</dt>
              <dd>{data.definitions.net_completed_sales}</dd>
            </div>
            <div className="md:col-span-2">
              <dt className="font-medium text-foreground">Low stock</dt>
              <dd>{data.definitions.low_stock}</dd>
            </div>
          </dl>
        </details>
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <ChartCard
          className="lg:col-span-2"
          title="Order volume"
          subtitle={`Orders created per ${data.range.granularity} · ${data.range.label}`}
        >
          {data.order_trends.every((point) => point.orders === 0) ? (
            <EmptyChart message="No orders were created in this range." />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.order_trends} margin={{ left: -18, right: 8, top: 8 }}>
                <defs>
                  <linearGradient id="admin-orders-gradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--chart-1)" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="var(--chart-1)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  tick={tickStyle}
                  interval="preserveStartEnd"
                />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={tickStyle} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value) => [`${value} orders`, "Orders"]}
                />
                <Area
                  type="monotone"
                  dataKey="orders"
                  stroke="var(--chart-1)"
                  strokeWidth={2}
                  fill="url(#admin-orders-gradient)"
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard
          title="Order status distribution"
          subtitle="Every order created in the selected range"
        >
          {statusData.length === 0 ? (
            <EmptyChart message="No order statuses to chart." />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={statusData}
                layout="vertical"
                margin={{ left: 8, right: 12, top: 4, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tickLine={false}
                  axisLine={false}
                  tick={tickStyle}
                />
                <YAxis
                  type="category"
                  dataKey="label"
                  width={104}
                  tickLine={false}
                  axisLine={false}
                  tick={tickStyle}
                />
                <Tooltip
                  cursor={{ fill: "var(--muted)" }}
                  contentStyle={tooltipStyle}
                  formatter={(value) => [`${value} orders`, "Orders"]}
                />
                <Bar dataKey="count" radius={[0, 6, 6, 0]}>
                  {statusData.map((entry, index) => (
                    <Cell key={entry.status} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title="Revenue trend"
          subtitle="GMV, completed revenue, refunds and net completed sales per period"
        >
          {data.order_trends.every(
            (point) => point.gmv === 0 && point.completed_revenue === 0 && point.refunds === 0,
          ) ? (
            <EmptyChart message="No sales or refunds in this range." />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={netTrend} margin={{ left: 0, right: 8, top: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  tick={tickStyle}
                  interval="preserveStartEnd"
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  tick={tickStyle}
                  tickFormatter={(value: number) => compactCurrency(value)}
                  width={62}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value, name) => [formatCurrency(Number(value)), String(name)]}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line
                  type="monotone"
                  dataKey="gmv"
                  name="GMV"
                  stroke="var(--chart-1)"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="completed_revenue"
                  name="Completed revenue"
                  stroke="var(--chart-2)"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="refunds"
                  name="Refunds"
                  stroke="var(--chart-3)"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="net_completed_sales"
                  name="Net completed sales"
                  stroke="var(--chart-4)"
                  strokeWidth={2}
                  strokeDasharray="4 3"
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard
          title="Registration trend"
          subtitle="New customer and seller accounts per period"
        >
          {data.registration_trends.every(
            (point) => point.customers === 0 && point.sellers === 0,
          ) ? (
            <EmptyChart message="No new registrations in this range." />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.registration_trends} margin={{ left: -18, right: 8, top: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  tick={tickStyle}
                  interval="preserveStartEnd"
                />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={tickStyle} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value, name) => [`${value} accounts`, String(name)]}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line
                  type="monotone"
                  dataKey="customers"
                  name="Customers"
                  stroke="var(--chart-2)"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="sellers"
                  name="Sellers"
                  stroke="var(--chart-4)"
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          )}
        </ChartCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Category-wise sales" subtitle="Item revenue before order-level discounts">
          {data.category_sales.length === 0 ? (
            <EmptyChart message="No category sales in this range." />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.category_sales}
                layout="vertical"
                margin={{ left: 8, right: 16, top: 4, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
                <XAxis
                  type="number"
                  tickLine={false}
                  axisLine={false}
                  tick={tickStyle}
                  tickFormatter={(value: number) => compactCurrency(value)}
                />
                <YAxis
                  type="category"
                  dataKey="category"
                  width={110}
                  tickLine={false}
                  axisLine={false}
                  tick={tickStyle}
                />
                <Tooltip
                  cursor={{ fill: "var(--muted)" }}
                  contentStyle={tooltipStyle}
                  formatter={(value, name) =>
                    name === "revenue"
                      ? [formatCurrency(Number(value)), "Revenue"]
                      : [`${value} units`, "Units"]
                  }
                />
                <Bar dataKey="revenue" radius={[0, 6, 6, 0]}>
                  {data.category_sales.map((entry, index) => (
                    <Cell
                      key={entry.category_id}
                      fill={CHART_COLORS[index % CHART_COLORS.length]}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard
          title="Top-selling products"
          subtitle="By merchandise revenue in the selected range"
        >
          {data.top_products.length === 0 ? (
            <EmptyChart message="No product sales in this range." />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.top_products}
                layout="vertical"
                margin={{ left: 8, right: 16, top: 4, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
                <XAxis
                  type="number"
                  tickLine={false}
                  axisLine={false}
                  tick={tickStyle}
                  tickFormatter={(value: number) => compactCurrency(value)}
                />
                <YAxis
                  type="category"
                  dataKey="product_name"
                  width={130}
                  tickLine={false}
                  axisLine={false}
                  tick={tickStyle}
                />
                <Tooltip
                  cursor={{ fill: "var(--muted)" }}
                  contentStyle={tooltipStyle}
                  formatter={(value) => [formatCurrency(Number(value)), "Revenue"]}
                />
                <Bar dataKey="revenue" radius={[0, 6, 6, 0]}>
                  {data.top_products.map((entry, index) => (
                    <Cell key={entry.product_id} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title="Top-performing sellers"
          subtitle="Seller-attributed merchandise revenue in range"
        >
          {data.top_sellers.length === 0 ? (
            <EmptyChart message="No seller sales in this range." />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.top_sellers}
                layout="vertical"
                margin={{ left: 8, right: 16, top: 4, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
                <XAxis
                  type="number"
                  tickLine={false}
                  axisLine={false}
                  tick={tickStyle}
                  tickFormatter={(value: number) => compactCurrency(value)}
                />
                <YAxis
                  type="category"
                  dataKey="seller_name"
                  width={120}
                  tickLine={false}
                  axisLine={false}
                  tick={tickStyle}
                />
                <Tooltip
                  cursor={{ fill: "var(--muted)" }}
                  contentStyle={tooltipStyle}
                  formatter={(value) => [formatCurrency(Number(value)), "Revenue"]}
                />
                <Bar dataKey="revenue" radius={[0, 6, 6, 0]}>
                  {data.top_sellers.map((entry, index) => (
                    <Cell key={entry.seller_id} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <section className="rounded-2xl border border-border/60 bg-card p-5">
          <h3 className="font-display text-base font-semibold">Fulfilment snapshot</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Orders currently sitting in operational queues (selected range)
          </p>
          <dl className="mt-4 space-y-2.5 text-sm">
            {[
              ["Confirmed", data.orders.confirmed],
              ["Packed", data.orders.packed],
              ["Out for delivery", data.orders.out_for_delivery],
              ["Returned", data.orders.returned],
              ["Refunded", data.orders.refunded],
              ["Awaiting return review", data.orders.return_requests_awaiting_review],
            ].map(([label, value]) => (
              <div
                key={String(label)}
                className="flex items-center justify-between border-b border-border/50 pb-2 last:border-0"
              >
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="font-medium tabular-nums">
                  {Number(value).toLocaleString("en-IN")}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      <section className="rounded-2xl border border-border/60 bg-card">
        <div className="border-b border-border/60 p-5">
          <h2 className="font-display text-lg font-semibold">Recent orders</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Latest orders created inside the selected range
          </p>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Order</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Payment</TableHead>
              <TableHead className="text-right">Total</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.recent_orders.map((order) => (
              <TableRow key={order.id}>
                <TableCell className="font-mono text-xs">#{order.id.slice(0, 8)}</TableCell>
                <TableCell>{formatDate(order.created_at)}</TableCell>
                <TableCell>
                  <Badge variant="outline" className="capitalize">
                    {order.order_status.replace(/_/g, " ")}
                  </Badge>
                </TableCell>
                <TableCell>
                  <Badge variant="secondary" className="capitalize">
                    {order.payment_status.replace(/_/g, " ")}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">{formatCurrency(order.total_amount)}</TableCell>
              </TableRow>
            ))}
            {data.recent_orders.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="py-10 text-center text-sm text-muted-foreground">
                  No orders in this range.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </section>
    </div>
  );
}
