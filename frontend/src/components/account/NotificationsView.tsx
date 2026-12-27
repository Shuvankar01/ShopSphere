import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { AlertCircle, Bell, Check, CheckCheck, ExternalLink, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { AccountShell } from "@/components/account/AccountShell";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PremiumBadge } from "@/components/ui/premium";
import { notificationsApi } from "@/lib/api/notifications";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export function NotificationsView() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<"all" | "unread">("all");

  const notifications = useQuery({
    queryKey: ["notifications"],
    queryFn: () => notificationsApi.list(),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["notifications"] });
    qc.invalidateQueries({ queryKey: ["notifications-unread"] });
  };

  const markRead = useMutation({
    mutationFn: (id: string) => notificationsApi.markRead(id),
    onSuccess: () => {
      invalidate();
    },
    onError: (e: Error) => {
      toast.dismiss();
      toast.error(e.message || "Could not mark notification as read");
    },
  });

  const markAllRead = useMutation({
    mutationFn: () => notificationsApi.markAllRead(),
    onSuccess: () => {
      toast.dismiss();
      toast.success("All notifications marked as read");
      invalidate();
    },
    onError: (e: Error) => {
      toast.dismiss();
      toast.error(e.message || "Could not mark all notifications as read");
    },
  });

  const items = useMemo(() => notifications.data ?? [], [notifications.data]);
  const unreadCount = items.filter((n) => !n.is_read).length;
  const visibleItems = useMemo(
    () => (filter === "unread" ? items.filter((n) => !n.is_read) : items),
    [items, filter],
  );

  return (
    <AccountShell
      title="Notifications"
      subtitle="Order updates, return status alerts, and support responses."
    >
      <div className="rounded-xl border border-border/60 bg-card p-6 shadow-xs sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/60 pb-5">
          <div className="flex items-center gap-2.5">
            <Bell className="h-4 w-4 text-primary" />
            <h2 className="font-display text-lg font-semibold text-foreground">
              Notifications centre
            </h2>
            {!notifications.isLoading && !notifications.isError && unreadCount > 0 && (
              <PremiumBadge variant="secondary" size="sm">
                {unreadCount} unread
              </PremiumBadge>
            )}
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={unreadCount === 0 || markAllRead.isPending}
            onClick={() => markAllRead.mutate()}
            className="min-h-[44px] gap-1.5 text-xs"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            <span>{markAllRead.isPending ? "Updating…" : "Mark all read"}</span>
          </Button>
        </div>

        <div role="tablist" aria-label="Filter notifications" className="mt-5 flex gap-2">
          <button
            type="button"
            role="tab"
            aria-selected={filter === "all"}
            onClick={() => setFilter("all")}
            className={cn(
              "min-h-[44px] rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors motion-reduce:transition-none",
              filter === "all"
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
            )}
          >
            All ({items.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === "unread"}
            onClick={() => setFilter("unread")}
            className={cn(
              "min-h-[44px] rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors motion-reduce:transition-none",
              filter === "unread"
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
            )}
          >
            Unread ({unreadCount})
          </button>
        </div>

        {notifications.isLoading ? (
          <div className="mt-6 space-y-3">
            <Skeleton className="h-20 w-full rounded-xl" />
            <Skeleton className="h-20 w-full rounded-xl" />
          </div>
        ) : notifications.isError ? (
          <div
            role="alert"
            className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Could not load your notifications.</span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => notifications.refetch()}
              className="min-h-[44px] gap-1.5"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Retry</span>
            </Button>
          </div>
        ) : visibleItems.length === 0 ? (
          <div className="mt-8 rounded-xl border border-dashed border-border bg-muted/20 p-10 text-center">
            <Bell className="mx-auto h-10 w-10 text-muted-foreground/70" />
            <h3 className="mt-4 text-sm font-semibold text-foreground">
              {filter === "unread" ? "No unread notifications" : "No notifications yet"}
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              {filter === "unread"
                ? "You're all caught up."
                : "Updates about your orders, returns, and support requests will appear here."}
            </p>
          </div>
        ) : (
          <div className="mt-6 space-y-3">
            {visibleItems.map((n) => {
              const maybeLink = (n as unknown as { link?: string | null }).link;
              const safeLink =
                typeof maybeLink === "string" && maybeLink.startsWith("/") ? maybeLink : null;
              return (
                <article
                  key={n.id}
                  className={cn(
                    "flex flex-col gap-3 rounded-xl border p-4 transition-colors sm:flex-row sm:items-start sm:justify-between motion-reduce:transition-none",
                    n.is_read ? "border-border/60 bg-card" : "border-primary/40 bg-primary/[0.03]",
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {!n.is_read && (
                        <span
                          aria-label="Unread"
                          className="inline-block h-2 w-2 shrink-0 rounded-full bg-primary"
                        />
                      )}
                      <h3 className="text-sm font-semibold text-foreground">{n.title}</h3>
                      {n.type && (
                        <PremiumBadge variant="muted" size="sm">
                          {n.type}
                        </PremiumBadge>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">{n.body}</p>
                    <p className="mt-2 text-[11px] text-muted-foreground">
                      {formatDateTime(n.created_at)}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {safeLink && (
                      <Link to={safeLink}>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="min-h-[44px] gap-1 text-xs"
                        >
                          <span>View</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Button>
                      </Link>
                    )}
                    {!n.is_read && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={markRead.isPending}
                        onClick={() => markRead.mutate(n.id)}
                        className="min-h-[44px] gap-1 text-xs text-primary hover:bg-primary/10"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Mark as read</span>
                      </Button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </AccountShell>
  );
}
