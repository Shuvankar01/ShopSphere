import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Bell, CheckCheck, Inbox } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { notificationsApi } from "@/lib/api/notifications";
import { formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/control-center/notifications")({
  component: AdminNotifications,
});

type NotificationFilter = "all" | "unread" | "read";

function AdminNotifications() {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<NotificationFilter>("all");

  const notifications = useQuery({
    queryKey: ["notifications"],
    queryFn: () => notificationsApi.list(),
    refetchInterval: 30_000,
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["notifications"] });

  const markRead = useMutation({
    mutationFn: (id: string) => notificationsApi.markRead(id),
    onSuccess: invalidate,
    onError: (error: Error) => toast.error(error.message || "Could not update notification"),
  });

  const markAllRead = useMutation({
    mutationFn: () => notificationsApi.markAllRead(),
    onSuccess: () => {
      invalidate();
      toast.success("All notifications marked read");
    },
    onError: (error: Error) => toast.error(error.message || "Could not update notifications"),
  });

  const rows = notifications.data ?? [];
  const unread = rows.filter((notification) => !notification.is_read).length;
  const visible = rows.filter((notification) => {
    if (filter === "unread") return !notification.is_read;
    if (filter === "read") return notification.is_read;
    return true;
  });

  return (
    <div className="mx-auto max-w-4xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold">Notifications</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Operational alerts addressed to your administrator account.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={filter} onValueChange={(value) => setFilter(value as NotificationFilter)}>
            <SelectTrigger className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="unread">Unread</SelectItem>
              <SelectItem value="read">Read</SelectItem>
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            disabled={unread === 0 || markAllRead.isPending}
            onClick={() => markAllRead.mutate()}
          >
            <CheckCheck className="mr-1.5 h-4 w-4" /> Mark all read
          </Button>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <Badge variant="outline">{rows.length} total</Badge>
        <Badge variant={unread > 0 ? "secondary" : "outline"}>{unread} unread</Badge>
      </div>

      <div className="mt-4 space-y-3">
        {notifications.isLoading ? (
          <>
            <Skeleton className="h-24 w-full rounded-2xl" />
            <Skeleton className="h-24 w-full rounded-2xl" />
            <Skeleton className="h-24 w-full rounded-2xl" />
          </>
        ) : !visible.length ? (
          <div className="rounded-2xl border border-dashed border-border bg-muted/20 p-12 text-center">
            <Inbox className="mx-auto h-8 w-8 text-muted-foreground" />
            <p className="mt-3 text-sm text-muted-foreground">
              {rows.length === 0
                ? "No notifications yet. Operational alerts will appear here."
                : `No ${filter} notifications.`}
            </p>
          </div>
        ) : (
          visible.map((notification) => (
            <article
              key={notification.id}
              className={`rounded-2xl border bg-card p-5 ${
                notification.is_read ? "border-border/60" : "border-accent/40"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 gap-3">
                  <span
                    className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                      notification.is_read
                        ? "bg-muted text-muted-foreground"
                        : "bg-accent/15 text-accent"
                    }`}
                  >
                    <Bell className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-medium">{notification.title}</h2>
                      {!notification.is_read && (
                        <span className="h-2 w-2 rounded-full bg-accent" aria-label="Unread" />
                      )}
                    </div>
                    <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">
                      {notification.body}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                      <span>{formatDateTime(notification.created_at)}</span>
                      {notification.type && <Badge variant="outline">{notification.type}</Badge>}
                    </div>
                  </div>
                </div>
                {!notification.is_read && (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={markRead.isPending}
                    onClick={() => markRead.mutate(notification.id)}
                  >
                    Mark read
                  </Button>
                )}
              </div>
            </article>
          ))
        )}
      </div>
    </div>
  );
}
