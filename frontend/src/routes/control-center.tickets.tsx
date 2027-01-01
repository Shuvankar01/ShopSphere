import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, useRef } from "react";
import {
  LifeBuoy,
  MessageSquare,
  Send,
  Paperclip,
  CheckCircle2,
  Clock,
  Filter,
  User,
  ShieldCheck,
  ChevronRight,
  ExternalLink,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ticketsApi } from "@/lib/api/tickets";
import { formatDate, formatDateTime } from "@/lib/format";
import { resolveImageUrl } from "@/lib/media";
import { useAuth } from "@/lib/auth/AuthContext";
import type { SupportTicket, TicketCategory, TicketStatus } from "@/lib/types";

export const Route = createFileRoute("/control-center/tickets")({
  component: AdminTicketsPage,
});

const statusStyles: Record<string, string> = {
  open: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  in_progress: "bg-blue-500/15 text-blue-700 dark:text-blue-300",
  resolved: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  closed: "bg-muted text-muted-foreground",
};

const priorityStyles: Record<string, string> = {
  low: "bg-muted text-muted-foreground",
  normal: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
  high: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  urgent: "bg-destructive/15 text-destructive font-semibold",
};

const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp"];

function AdminTicketsPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");

  // Admin reply form
  const [replyMessage, setReplyMessage] = useState("");
  const [replyAttachment, setReplyAttachment] = useState<File | null>(null);
  const [replyPreview, setReplyPreview] = useState<string | null>(null);
  const replyFileRef = useRef<HTMLInputElement>(null);

  const tickets = useQuery({
    queryKey: ["admin-tickets", statusFilter, categoryFilter],
    queryFn: () =>
      ticketsApi.adminList({
        status: statusFilter === "all" ? undefined : statusFilter,
        category: categoryFilter === "all" ? undefined : categoryFilter,
      }),
  });

  const activeTicket = useQuery({
    queryKey: ["admin-ticket-detail", selectedTicketId],
    queryFn: () => (selectedTicketId ? ticketsApi.get(selectedTicketId) : null),
    enabled: !!selectedTicketId,
  });

  const updateStatus = useMutation({
    mutationFn: ({ ticketId, status }: { ticketId: string; status: TicketStatus }) =>
      ticketsApi.updateStatus(ticketId, status),
    onSuccess: () => {
      toast.success("Ticket status updated");
      qc.invalidateQueries({ queryKey: ["admin-tickets"] });
      qc.invalidateQueries({ queryKey: ["admin-ticket-detail", selectedTicketId] });
    },
    onError: (e: Error) => toast.error(e.message || "Failed to update status"),
  });

  const sendReply = useMutation({
    mutationFn: async () => {
      if (!selectedTicketId || !replyMessage.trim()) return;
      let attachmentUrl: string | undefined = undefined;
      if (replyAttachment) {
        attachmentUrl = await ticketsApi.uploadAttachment(replyAttachment);
      }
      return ticketsApi.reply(selectedTicketId, replyMessage.trim(), attachmentUrl);
    },
    onSuccess: () => {
      toast.success("Response sent to customer");
      setReplyMessage("");
      setReplyAttachment(null);
      setReplyPreview(null);
      qc.invalidateQueries({ queryKey: ["admin-tickets"] });
      qc.invalidateQueries({ queryKey: ["admin-ticket-detail", selectedTicketId] });
    },
    onError: (e: Error) => toast.error(e.message || "Failed to send response"),
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!ALLOWED_MIME.includes(file.type)) {
      toast.error("Only PNG, JPEG, and WebP raster images are allowed");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Attachment must be 5 MB or smaller");
      return;
    }
    setReplyAttachment(file);
    setReplyPreview(URL.createObjectURL(file));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Customer Support Tickets</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Resolve customer inquiries, returns issues, order questions, and support disputes.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-36 text-xs">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="open">Open</SelectItem>
              <SelectItem value="in_progress">In Progress</SelectItem>
              <SelectItem value="resolved">Resolved</SelectItem>
              <SelectItem value="closed">Closed</SelectItem>
            </SelectContent>
          </Select>

          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="w-36 text-xs">
              <SelectValue placeholder="Category" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Categories</SelectItem>
              <SelectItem value="order">Order Issues</SelectItem>
              <SelectItem value="return">Returns & Refunds</SelectItem>
              <SelectItem value="payment">Payment</SelectItem>
              <SelectItem value="product">Product</SelectItem>
              <SelectItem value="account">Account</SelectItem>
              <SelectItem value="general">General</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Tickets queue */}
        <div className="lg:col-span-1 space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground px-1">
            Ticket Queue ({tickets.data?.total ?? 0})
          </div>

          {tickets.isLoading && (
            <div className="space-y-3">
              <Skeleton className="h-24 w-full rounded-xl" />
              <Skeleton className="h-24 w-full rounded-xl" />
            </div>
          )}

          {tickets.data?.items.length === 0 && (
            <div className="rounded-xl border border-dashed border-border/60 p-6 text-center text-xs text-muted-foreground">
              No support tickets found matching this filter.
            </div>
          )}

          <div className="space-y-2 max-h-[75vh] overflow-y-auto pr-1">
            {tickets.data?.items.map((t) => {
              const isSelected = t.id === selectedTicketId;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedTicketId(t.id)}
                  className={`w-full text-left rounded-xl border p-4 transition-all ${
                    isSelected
                      ? "border-primary bg-primary/5 shadow-sm"
                      : "border-border/60 bg-card hover:border-border hover:bg-muted/30"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full uppercase tracking-wider ${statusStyles[t.status] || "bg-muted"}`}
                    >
                      {t.status.replace("_", " ")}
                    </span>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded uppercase font-medium ${priorityStyles[t.priority] || "bg-muted"}`}
                    >
                      {t.priority}
                    </span>
                  </div>
                  <p className="mt-2 text-sm font-medium text-foreground line-clamp-1">
                    {t.subject}
                  </p>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-muted-foreground">
                    <span className="capitalize">{t.category}</span>
                    <span>{formatDate(t.created_at)}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected ticket thread & admin actions */}
        <div className="lg:col-span-2">
          {selectedTicketId && activeTicket.data ? (
            <div className="rounded-2xl border border-border/60 bg-card flex flex-col h-[75vh]">
              {/* Header */}
              <div className="p-4 sm:p-5 border-b border-border/60 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base sm:text-lg font-bold text-foreground">
                      {activeTicket.data.subject}
                    </h2>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full uppercase ${statusStyles[activeTicket.data.status] || "bg-muted"}`}
                    >
                      {activeTicket.data.status.replace("_", " ")}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Ticket #{activeTicket.data.id.slice(0, 8)} • User #
                    {activeTicket.data.user_id.slice(0, 8)} • Category:{" "}
                    <span className="capitalize font-medium text-foreground">
                      {activeTicket.data.category}
                    </span>
                    {activeTicket.data.order_id && (
                      <span> • Linked Order #{activeTicket.data.order_id.slice(0, 8)}</span>
                    )}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <Select
                    value={activeTicket.data.status}
                    onValueChange={(val) =>
                      updateStatus.mutate({
                        ticketId: activeTicket.data!.id,
                        status: val as TicketStatus,
                      })
                    }
                  >
                    <SelectTrigger className="w-36 text-xs h-8">
                      <SelectValue placeholder="Set status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="open">Open</SelectItem>
                      <SelectItem value="in_progress">In Progress</SelectItem>
                      <SelectItem value="resolved">Resolved</SelectItem>
                      <SelectItem value="closed">Closed</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Message thread */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
                {activeTicket.data.messages?.map((m) => {
                  const isStaff = m.sender_role === "admin";
                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${isStaff ? "items-end" : "items-start"}`}
                    >
                      <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground mb-1">
                        <span className="font-semibold text-foreground">
                          {isStaff ? "Administrator (Staff)" : m.sender_name || "Customer"}
                        </span>
                        <span>• {formatDateTime(m.created_at)}</span>
                      </div>
                      <div
                        className={`max-w-[85%] rounded-2xl p-4 text-xs sm:text-sm whitespace-pre-line leading-relaxed ${
                          isStaff
                            ? "bg-primary text-primary-foreground rounded-tr-none"
                            : "bg-muted text-foreground border border-border/60 rounded-tl-none"
                        }`}
                      >
                        {m.message}
                        {m.attachment_url && (
                          <div className="mt-3">
                            {resolveImageUrl(m.attachment_url) && (
                              <a
                                href={resolveImageUrl(m.attachment_url)!}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="block overflow-hidden rounded-lg border border-border/60 hover:opacity-90 transition-opacity"
                              >
                                <img
                                  src={resolveImageUrl(m.attachment_url)!}
                                  alt="Attachment"
                                  className="max-h-52 max-w-full object-cover"
                                />
                              </a>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Reply box */}
              <div className="p-4 border-t border-border/60 bg-muted/20">
                {replyPreview && (
                  <div className="mb-2 flex items-center gap-2">
                    <img
                      src={replyPreview}
                      alt=""
                      className="h-12 w-12 rounded object-cover border"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setReplyAttachment(null);
                        setReplyPreview(null);
                      }}
                      className="text-xs text-destructive hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <input
                    ref={replyFileRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={handleFileChange}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => replyFileRef.current?.click()}
                    title="Attach image (PNG, JPG, WebP)"
                  >
                    <Paperclip className="h-4 w-4" />
                  </Button>
                  <Input
                    placeholder="Type official response to customer..."
                    value={replyMessage}
                    onChange={(e) => setReplyMessage(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        if (replyMessage.trim()) sendReply.mutate();
                      }
                    }}
                  />
                  <Button
                    size="sm"
                    disabled={!replyMessage.trim() || sendReply.isPending}
                    onClick={() => sendReply.mutate()}
                  >
                    <Send className="h-4 w-4 mr-1" />
                    {sendReply.isPending ? "Sending…" : "Send Reply"}
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            <div className="h-[75vh] rounded-2xl border border-dashed border-border/60 flex flex-col items-center justify-center p-8 text-center text-muted-foreground">
              <LifeBuoy className="h-10 w-10 text-muted-foreground/40 mb-3" />
              <p className="text-sm font-medium text-foreground">Select a Support Ticket</p>
              <p className="text-xs mt-1 max-w-sm">
                Select a ticket from the queue on the left to inspect customer messages,
                attachments, and respond.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
