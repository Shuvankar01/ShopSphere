import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  Search,
  Slash,
  Users2,
  UserCog,
  ShieldAlert,
  Power,
  Clock,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { adminApi } from "@/lib/api/admin";
import { formatDate } from "@/lib/format";
import type {
  PaginatedUsers,
  User,
  UserDetail,
  UserListItem,
  UserStatusChange,
  UserRoleChange,
} from "@/lib/types";

export const Route = createFileRoute("/control-center/users")({
  component: AdminUsers,
});

type StatusFilter = "all" | "active" | "suspended" | "deactivated";
type RoleFilter = "all" | "customer" | "seller" | "admin";

const SUSPENSION_DURATIONS: { value: number; label: string }[] = [
  { value: 1, label: "1 hour" },
  { value: 24, label: "24 hours" },
  { value: 168, label: "7 days" },
  { value: 720, label: "30 days" },
];

function AdminUsers() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [page, setPage] = useState(1);
  const [selectedUser, setSelectedUser] = useState<UserDetail | null>(null);
  const [dialogMode, setDialogMode] = useState<
    "suspend" | "deactivate" | "activate" | "role" | null
  >(null);
  const [suspendHours, setSuspendHours] = useState("24");
  const [newRole, setNewRole] = useState<"customer" | "seller" | "admin" | "">("");
  const [roleReason, setRoleReason] = useState("");

  const params = {
    q: search || undefined,
    role: roleFilter === "all" ? undefined : roleFilter,
    status: statusFilter === "all" ? undefined : statusFilter,
    page,
    limit: 24,
  };

  const query = useQuery({
    queryKey: ["admin-users", params],
    queryFn: () => adminApi.usersFiltered(params),
  });

  const users = query.data?.items ?? [];
  const total = query.data?.total ?? 0;

  const statusChange = useMutation({
    mutationFn: ({ id, data }: { id: string; data: UserStatusChange }) =>
      adminApi.changeUserStatus(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      queryClient.invalidateQueries({ queryKey: ["admin-user-detail"] });
      toast.success("Account status updated");
      setSelectedUser(null);
      setDialogMode(null);
      setSuspendHours("24");
    },
    onError: (e: { response?: { data?: { detail?: string } } }) => {
      toast.error(e.response?.data?.detail || "Failed to update status");
    },
  });

  const roleChange = useMutation({
    mutationFn: ({ id, data }: { id: string; data: UserRoleChange }) =>
      adminApi.changeUserRole(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      toast.success("User role updated");
      setSelectedUser(null);
      setDialogMode(null);
    },
    onError: (e: { response?: { data?: { detail?: string } } }) => {
      toast.error(e.response?.data?.detail || "Failed to update role");
    },
  });

  const handleSuspend = (user: UserListItem) => {
    setSelectedUser(user as UserDetail);
    setDialogMode("suspend");
    setSuspendHours("24");
  };

  const handleDeactivate = (user: UserListItem) => {
    setSelectedUser(user as UserDetail);
    setDialogMode("deactivate");
  };

  const handleActivate = (user: UserListItem) => {
    setSelectedUser(user as UserDetail);
    setDialogMode("activate");
  };

  const handleRoleChange = (user: UserListItem) => {
    setSelectedUser(user as UserDetail);
    setDialogMode("role");
  };

  const statusBadge = (status: string, suspendedUntil?: string | null) => {
    switch (status) {
      case "active":
        return <Badge className="bg-accent/15 text-accent-foreground">Active</Badge>;
      case "suspended": {
        if (suspendedUntil) {
          const expiry = new Date(suspendedUntil);
          const now = new Date();
          if (expiry <= now) {
            return <Badge variant="outline">Suspended (expired)</Badge>;
          }
          return <Badge variant="outline">Suspended</Badge>;
        }
        return <Badge variant="outline">Suspended</Badge>;
      }
      case "deactivated":
        return <Badge variant="destructive">Deactivated</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  const totalPages = Math.ceil(total / 24) || 1;

  const isLastAdmin = (user: UserDetail) => {
    return user.role === "admin" && user.status === "active";
  };

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="font-display text-3xl font-semibold">User Management</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Search, filter, suspend (temporary), deactivate (permanent), and change roles across all
            accounts.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
          <Input
            placeholder="Search by name or email…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full sm:w-64"
          />
          <Select
            value={roleFilter}
            onValueChange={(v) => {
              setRoleFilter(v as RoleFilter);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-40">
              <SelectValue placeholder="Role" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Roles</SelectItem>
              <SelectItem value="customer">Customer</SelectItem>
              <SelectItem value="seller">Seller</SelectItem>
              <SelectItem value="admin">Admin</SelectItem>
            </SelectContent>
          </Select>
          <Select
            value={statusFilter}
            onValueChange={(v) => {
              setStatusFilter(v as StatusFilter);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-48">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="suspended">Suspended</SelectItem>
              <SelectItem value="deactivated">Deactivated</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-border/60 bg-card">
        {query.isLoading ? (
          <Skeleton className="h-64 w-full" />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Joined</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((u) => {
                  const isAdmin = u.role === "admin";
                  const isSelf = false; // server-side handles self-protection
                  return (
                    <TableRow key={u.id}>
                      <TableCell className="font-medium">{u.full_name}</TableCell>
                      <TableCell className="text-muted-foreground">{u.email}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="capitalize">
                          {u.role}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {statusBadge(u.status, u.suspended_until)}
                        {u.suspended_until && u.status === "suspended" && (
                          <div className="text-xs text-muted-foreground mt-1">
                            Expires {formatDate(u.suspended_until)}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-right text-muted-foreground text-sm">
                        {formatDate(u.created_at)}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex flex-col gap-1">
                          {u.status === "active" ? (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleSuspend(u)}
                              disabled={isAdmin}
                            >
                              <Clock className="mr-1.5 h-3.5 w-3.5" /> Suspend
                            </Button>
                          ) : u.status === "suspended" ? (
                            <>
                              <Button size="sm" variant="default" onClick={() => handleActivate(u)}>
                                <AlertTriangle className="mr-1.5 h-3.5 w-3.5" /> Reactivate
                              </Button>
                              <Button
                                size="sm"
                                variant="destructive"
                                onClick={() => handleDeactivate(u)}
                                disabled={isAdmin}
                              >
                                Deactivate
                              </Button>
                            </>
                          ) : (
                            // deactivated
                            <Button
                              size="sm"
                              variant="default"
                              onClick={() => handleActivate(u)}
                              disabled={isAdmin}
                            >
                              <AlertTriangle className="mr-1.5 h-3.5 w-3.5" /> Activate
                            </Button>
                          )}
                          <Button
                            size="sm"
                            onClick={() => handleRoleChange(u)}
                            disabled={isAdmin || u.status !== "active"}
                          >
                            Change Role
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
                {users.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                      No users found.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        )}
        {total > 0 && (
          <div className="border-t border-border/60 bg-muted/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="text-sm text-muted-foreground">
              Showing {users.length} of {total} accounts
            </div>
            <div className="flex items-center gap-2 text-sm">
              <Button
                size="sm"
                variant="outline"
                disabled={page === 1}
                onClick={() => setPage(page - 1)}
              >
                Prev
              </Button>
              <span className="text-muted-foreground">
                Page {page} of {totalPages}
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={page === totalPages}
                onClick={() => setPage(page + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Suspend dialog */}
      <Dialog
        open={dialogMode === "suspend" && !!selectedUser}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedUser(null);
            setDialogMode(null);
            setSuspendHours("24");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Suspend Account</DialogTitle>
            <DialogDescription>
              Temporarily suspend <b>{selectedUser?.full_name}</b> ({selectedUser?.email}). The
              account will be blocked from signing in until the suspension expires.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Suspend for</Label>
              <Select value={suspendHours} onValueChange={(v) => setSuspendHours(v as string)}>
                <SelectTrigger className="w-48">
                  <SelectValue placeholder="Duration" />
                </SelectTrigger>
                <SelectContent>
                  {SUSPENSION_DURATIONS.map((d) => (
                    <SelectItem key={d.value} value={String(d.value)}>
                      {d.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Label>Reason (required)</Label>
            <Textarea
              id="suspend-reason"
              placeholder="Explain the administrative reason…"
              className="h-32"
            />
            <p className="text-xs text-muted-foreground">
              The suspension will automatically expire after the selected duration.
            </p>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setDialogMode(null);
                setSelectedUser(null);
                setSuspendHours("24");
              }}
            >
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (!selectedUser) return;
                const reason = (
                  document.getElementById("suspend-reason") as HTMLTextAreaElement
                ).value.trim();
                if (!reason) {
                  toast.error("Reason is required");
                  return;
                }
                const hours = parseInt(suspendHours, 10);
                const suspendedUntil = new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
                statusChange.mutate({
                  id: selectedUser.id,
                  data: {
                    status: "suspended",
                    reason,
                    suspended_until: suspendedUntil,
                  },
                });
              }}
            >
              Suspend Account
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Deactivate dialog */}
      <Dialog
        open={dialogMode === "deactivate" && !!selectedUser}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedUser(null);
            setDialogMode(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Deactivate Account</DialogTitle>
            <DialogDescription>
              Permanently deactivate <b>{selectedUser?.full_name}</b> ({selectedUser?.email}). This
              cannot be undone except by an administrator explicitly reactivating the account. All
              order history and audit records are preserved.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Label>Reason (required)</Label>
            <Textarea
              id="deactivate-reason"
              placeholder="Explain the administrative reason…"
              className="h-32"
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setDialogMode(null);
                setSelectedUser(null);
              }}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (!selectedUser) return;
                const reason = (
                  document.getElementById("deactivate-reason") as HTMLTextAreaElement
                ).value.trim();
                if (!reason) {
                  toast.error("Reason is required");
                  return;
                }
                statusChange.mutate({
                  id: selectedUser.id,
                  data: {
                    status: "deactivated",
                    reason,
                  },
                });
              }}
            >
              Deactivate Account
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Activate dialog */}
      <Dialog
        open={dialogMode === "activate" && !!selectedUser}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedUser(null);
            setDialogMode(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Activate Account</DialogTitle>
            <DialogDescription>
              Reactivate <b>{selectedUser?.full_name}</b> ({selectedUser?.email}). The account will
              be able to sign in again immediately.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              This clears any suspension and restores full account access.
            </p>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setDialogMode(null);
                setSelectedUser(null);
              }}
            >
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (!selectedUser) return;
                statusChange.mutate({
                  id: selectedUser.id,
                  data: {
                    status: "active",
                    reason: "Reactivated by administrator",
                  },
                });
              }}
            >
              Activate Account
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Role change dialog */}
      <Dialog
        open={dialogMode === "role" && !!selectedUser}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedUser(null);
            setDialogMode(null);
            setRoleReason("");
            setNewRole("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Change Role</DialogTitle>
            <DialogDescription>
              Change the role of <b>{selectedUser?.full_name}</b> ({selectedUser?.email}). This
              affects what the user can do in the system.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Label>New Role</Label>
            <Select
              value={newRole}
              onValueChange={(v) => setNewRole(v as "customer" | "seller" | "admin")}
            >
              <SelectTrigger className="w-48">
                <SelectValue placeholder="Select role" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="customer">Customer</SelectItem>
                <SelectItem value="seller">Seller</SelectItem>
                <SelectItem value="admin">Admin</SelectItem>
              </SelectContent>
            </Select>
            <Label>Reason (required)</Label>
            <Textarea
              id="role-reason"
              placeholder="Explain why this role change is necessary…"
              className="h-32"
              value={roleReason}
              onChange={(e) => setRoleReason(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Cannot change the last active administrator or your own role. Customer→seller
              promotion requires a seller application through the approval workflow.
            </p>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setDialogMode(null);
                setSelectedUser(null);
                setRoleReason("");
                setNewRole("");
              }}
            >
              Cancel
            </Button>
            <Button
              disabled={roleChange.isPending || !selectedUser || !newRole || !roleReason.trim()}
              onClick={() => {
                if (!selectedUser || !newRole || !roleReason.trim()) return;
                roleChange.mutate({
                  id: selectedUser.id,
                  data: { role: newRole, reason: roleReason.trim() },
                });
              }}
            >
              {roleChange.isPending ? "Saving…" : "Change Role"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
