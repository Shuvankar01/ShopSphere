import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { RefreshCw, ScrollText, Search, ShieldCheck, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/control-center/audit-logs")({
  component: AdminAuditLogs,
});

function AdminAuditLogs() {
  const [search, setSearch] = useState("");
  const logs = useQuery({
    queryKey: ["admin-audit-logs"],
    queryFn: () => adminApi.auditLogs(200),
  });

  const rows = useMemo(() => logs.data ?? [], [logs.data]);
  const actors = useMemo(
    () => new Set(rows.map((log) => log.actor_id ?? log.actor_email ?? "system")).size,
    [rows],
  );
  const actions = useMemo(() => new Set(rows.map((log) => log.action)).size, [rows]);

  const visible = rows.filter((log) => {
    const query = search.trim().toLowerCase();
    if (!query) return true;
    return [log.actor_email, log.actor_id, log.action, log.entity, log.entity_id, log.details]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(query));
  });

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold">Audit logs</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Immutable record of privileged actions. Newest events are shown first (up to 200).
          </p>
        </div>
        <Button
          variant="outline"
          disabled={logs.isFetching}
          onClick={() => logs.refetch()}
          aria-label="Refresh audit logs"
        >
          <RefreshCw className={`mr-1.5 h-4 w-4 ${logs.isFetching ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-border/60 bg-card p-5">
          <ScrollText className="h-5 w-5 text-accent" />
          <div className="mt-4 text-xs uppercase tracking-wider text-muted-foreground">
            Events loaded
          </div>
          <div className="mt-1 text-2xl font-semibold">{rows.length}</div>
        </div>
        <div className="rounded-2xl border border-border/60 bg-card p-5">
          <UserRound className="h-5 w-5 text-accent" />
          <div className="mt-4 text-xs uppercase tracking-wider text-muted-foreground">
            Unique actors
          </div>
          <div className="mt-1 text-2xl font-semibold">{actors}</div>
        </div>
        <div className="rounded-2xl border border-border/60 bg-card p-5">
          <ShieldCheck className="h-5 w-5 text-accent" />
          <div className="mt-4 text-xs uppercase tracking-wider text-muted-foreground">
            Action types
          </div>
          <div className="mt-1 text-2xl font-semibold">{actions}</div>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search actor, action, entity or details"
            className="pl-9"
          />
        </div>
        <Badge variant="outline">{visible.length} shown</Badge>
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl border border-border/60 bg-card">
        {logs.isLoading ? (
          <Skeleton className="h-64 w-full" />
        ) : logs.isError ? (
          <div className="p-12 text-center text-sm text-muted-foreground">
            Could not load audit logs. Try refreshing.
          </div>
        ) : !visible.length ? (
          <div className="p-12 text-center">
            <ScrollText className="mx-auto h-8 w-8 text-muted-foreground" />
            <p className="mt-3 text-sm text-muted-foreground">
              {rows.length === 0 ? "No audit events recorded yet." : "No events match your search."}
            </p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Actor</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>Entity</TableHead>
                <TableHead>Details</TableHead>
                <TableHead>IP</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((log) => (
                <TableRow key={log.id}>
                  <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                    {formatDateTime(log.created_at)}
                  </TableCell>
                  <TableCell>
                    <div className="text-sm font-medium">
                      {log.actor_email || (log.actor_id ? "Unknown actor" : "System")}
                    </div>
                    {log.actor_id && (
                      <div className="font-mono text-[11px] text-muted-foreground">
                        {log.actor_id.slice(0, 8)}
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="font-mono text-[11px]">
                      {log.action}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {log.entity || "—"}
                    {log.entity_id && (
                      <span className="ml-1 font-mono text-[11px]">
                        #{log.entity_id.slice(0, 8)}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="max-w-sm">
                    <p className="truncate text-sm text-muted-foreground" title={log.details ?? ""}>
                      {log.details || "—"}
                    </p>
                  </TableCell>
                  <TableCell className="font-mono text-[11px] text-muted-foreground">
                    {log.ip_address || "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
    </div>
  );
}
