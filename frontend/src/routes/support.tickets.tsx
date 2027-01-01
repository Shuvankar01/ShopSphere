import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, useRef } from "react";
import {
  LifeBuoy,
  Plus,
  Send,
  Paperclip,
  CheckCircle2,
  Clock,
  AlertCircle,
  X,
  Image as ImageIcon,
  MessageSquare,
  ArrowLeft,
  ShieldAlert,
} from "lucide-react";
import { toast } from "sonner";
import { AccountShell } from "@/components/account/AccountShell";
import { RequireAuth } from "@/lib/auth/RequireAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ticketsApi } from "@/lib/api/tickets";
import { ordersApi } from "@/lib/api/orders";
import { formatDate, formatDateTime } from "@/lib/format";
import { resolveImageUrl } from "@/lib/media";
import { useAuth } from "@/lib/auth/AuthContext";
import type { SupportTicket, TicketCategory, TicketPriority } from "@/lib/types";

export const Route = createFileRoute("/support/tickets")({
  component: () => (
    <RequireAuth>
      <SupportTicketsPage />
    </RequireAuth>
  ),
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
  urgent: "bg-destructive/15 text-destructive",
};

const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp"];

function SupportTicketsPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);

  // New ticket form state
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState<TicketCategory>("general");
  const [priority, setPriority] = useState<TicketPriority>("normal");
  const [orderId, setOrderId] = useState<string>("");
  const [initialMessage, setInitialMessage] = useState("");
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
  const [attachmentPreview, setAttachmentPreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Active ticket reply state
  const [replyMessage, setReplyMessage] = useState("");
  const [replyAttachment, setReplyAttachment] = useState<File | null>(null);
  const [replyPreview, setReplyPreview] = useState<string | null>(null);
  const replyFileRef = useRef<HTMLInputElement>(null);

  const tickets = useQuery({
    queryKey: ["support-tickets"],
    queryFn: () => ticketsApi.listMine(),
  });

  const orders = useQuery({
    queryKey: ["orders-dropdown"],
    queryFn: () => ordersApi.list(),
  });

  const activeTicket = useQuery({
    queryKey: ["support-ticket", selectedTicketId],
    queryFn: () => (selectedTicketId ? ticketsApi.get(selectedTicketId) : null),
    enabled: !!selectedTicketId,
  });

  const createTicket = useMutation({
    mutationFn: async () => {
      let attachmentUrl: string | undefined = undefined;
      if (attachmentFile) {
        attachmentUrl = await ticketsApi.uploadAttachment(attachmentFile);
      }
      return ticketsApi.create({
        subject: subject.trim(),
        category,
        priority,
        order_id: orderId.trim() || undefined,
        initial_message: initialMessage.trim(),
        attachment_url: attachmentUrl,
      });
    },
    onSuccess: (newTicket) => {
      toast.success("Support ticket created!");
      setCreateModalOpen(false);
      setSubject("");
      setInitialMessage("");
      setOrderId("");
      setAttachmentFile(null);
      setAttachmentPreview(null);
      qc.invalidateQueries({ queryKey: ["support-tickets"] });
      setSelectedTicketId(newTicket.id);
    },
    onError: (e: Error) => toast.error(e.message || "Failed to create ticket"),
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
      toast.success("Message sent");
      setReplyMessage("");
      setReplyAttachment(null);
      setReplyPreview(null);
      qc.invalidateQueries({ queryKey: ["support-ticket", selectedTicketId] });
      qc.invalidateQueries({ queryKey: ["support-tickets"] });
    },
    onError: (e: Error) => toast.error(e.message || "Could not send message"),
  });

  const closeTicket = useMutation({
    mutationFn: () => {
      if (!selectedTicketId) throw new Error("No ticket selected");
      return ticketsApi.updateStatus(selectedTicketId, "closed");
    },
    onSuccess: () => {
      toast.success("Ticket closed");
      qc.invalidateQueries({ queryKey: ["support-ticket", selectedTicketId] });
      qc.invalidateQueries({ queryKey: ["support-tickets"] });
    },
    onError: (e: Error) => toast.error(e.message || "Could not close ticket"),
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>, isReply = false) => {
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
    const previewUrl = URL.createObjectURL(file);
    if (isReply) {
      setReplyAttachment(file);
      setReplyPreview(previewUrl);
    } else {
      setAttachmentFile(file);
      setAttachmentPreview(previewUrl);
    }
  };

  return (
    <AccountShell
      title="Support Center"
      subtitle="Create and track customer support requests with our support team."
    >
      <div className="rounded-xl border border-border/60 bg-card p-6 shadow-xs sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/60 pb-5">
          <div className="flex items-center gap-2">
            <LifeBuoy className="h-5 w-5 text-primary" />
            <h2 className="font-display text-lg font-semibold text-foreground">Your Tickets</h2>
          </div>
          <div className="flex items-center gap-3">
            <Link to="/help">
              <Button variant="outline" size="sm" className="min-h-[44px]">
                View FAQs
              </Button>
            </Link>
            <Button
              size="sm"
              onClick={() => setCreateModalOpen(true)}
              className="min-h-[44px] gap-1.5"
            >
              <Plus className="h-4 w-4" /> New Ticket
            </Button>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Ticket List column */}
          <div className="lg:col-span-1 space-y-3">
            <h3 className="text-sm font-semibold text-foreground px-1">Ticket list</h3>
            {tickets.isLoading && (
              <div className="space-y-3">
                <Skeleton className="h-20 w-full rounded-xl" />
                <Skeleton className="h-20 w-full rounded-xl" />
              </div>
            )}
            {tickets.isError && (
              <div
                role="alert"
                className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-xs text-destructive space-y-2"
              >
                <p>Could not load your support tickets.</p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => tickets.refetch()}
                  className="min-h-[44px]"
                >
                  Retry
                </Button>
              </div>
            )}
            {tickets.data?.length === 0 && (
              <div className="rounded-xl border border-dashed border-border/60 p-6 text-center text-xs text-muted-foreground">
                You haven't opened any support tickets yet.
              </div>
            )}
            <div className="space-y-2 max-h-[70vh] overflow-y-auto pr-1">
              {tickets.data?.map((t) => {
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
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full uppercase tracking-wider ${statusStyles[t.status] || "bg-muted"}`}
                      >
                        {t.status.replace("_", " ")}
                      </span>
                      <span className="text-[10px] text-muted-foreground">
                        {formatDate(t.created_at)}
                      </span>
                    </div>
                    <p className="mt-2 text-sm font-medium text-foreground line-clamp-1">
                      {t.subject}
                    </p>
                    <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                      <span className="capitalize">{t.category}</span>
                      <span className="capitalize text-[10px]">{t.priority} priority</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Conversation Detail column */}
          <div className="lg:col-span-2">
            {selectedTicketId && activeTicket.data ? (
              <div className="rounded-2xl border border-border/60 bg-card flex flex-col h-[75vh]">
                {/* Header */}
                <div className="p-4 sm:p-5 border-b border-border/60 flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base sm:text-lg font-bold text-foreground">
                        {activeTicket.data.subject}
                      </h3>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full uppercase ${statusStyles[activeTicket.data.status] || "bg-muted"}`}
                      >
                        {activeTicket.data.status.replace("_", " ")}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Ticket #{activeTicket.data.id.slice(0, 8)} • Category:{" "}
                      <span className="capitalize font-medium text-foreground">
                        {activeTicket.data.category}
                      </span>
                      {activeTicket.data.order_id && (
                        <span> • Order #{activeTicket.data.order_id.slice(0, 8)}</span>
                      )}
                    </p>
                  </div>
                  {activeTicket.data.status !== "closed" && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => closeTicket.mutate()}
                      disabled={closeTicket.isPending}
                    >
                      Close Ticket
                    </Button>
                  )}
                </div>

                {/* Messages Stream */}
                <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
                  {activeTicket.data.messages?.map((m) => {
                    const isStaff = m.sender_role === "admin";
                    const isMe = m.sender_id === user?.id;
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}
                      >
                        <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground mb-1">
                          <span className="font-semibold text-foreground">
                            {isStaff ? "ShopSphere Support" : m.sender_name || "Customer"}
                          </span>
                          <span>• {formatDateTime(m.created_at)}</span>
                        </div>
                        <div
                          className={`max-w-[85%] rounded-2xl p-4 text-xs sm:text-sm whitespace-pre-line leading-relaxed ${
                            isMe
                              ? "bg-primary text-primary-foreground rounded-tr-none"
                              : isStaff
                                ? "bg-muted/80 text-foreground border border-border/60 rounded-tl-none"
                                : "bg-card border border-border/60 text-foreground rounded-tl-none"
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
                                    className="max-h-48 max-w-full object-cover"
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

                {/* Reply Footer */}
                {activeTicket.data.status !== "closed" ? (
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
                        onChange={(e) => handleFileChange(e, true)}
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
                        placeholder="Type your response..."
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
                        {sendReply.isPending ? "Sending…" : "Send"}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 border-t border-border/60 text-center text-xs text-muted-foreground">
                    This ticket has been closed. If you require further assistance, please open a
                    new ticket.
                  </div>
                )}
              </div>
            ) : (
              <div className="h-[75vh] rounded-2xl border border-dashed border-border/60 flex flex-col items-center justify-center p-8 text-center text-muted-foreground">
                <LifeBuoy className="h-10 w-10 text-muted-foreground/40 mb-3" />
                <p className="text-sm font-medium text-foreground">No Ticket Selected</p>
                <p className="text-xs mt-1 max-w-sm">
                  Select a support ticket from the list or open a new ticket to chat with customer
                  support.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Create Ticket Dialog */}
        <Dialog open={createModalOpen} onOpenChange={setCreateModalOpen}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Create Support Ticket</DialogTitle>
              <DialogDescription>
                Describe your issue and an administrator will respond shortly.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-2 text-xs">
              <div className="space-y-1">
                <label className="font-medium text-foreground">Subject *</label>
                <Input
                  placeholder="Summary of the issue..."
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-medium text-foreground">Category *</label>
                  <Select
                    value={category}
                    onValueChange={(val) => setCategory(val as TicketCategory)}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Category" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="order">Order Issues</SelectItem>
                      <SelectItem value="return">Returns & Refunds</SelectItem>
                      <SelectItem value="payment">Simulated Payment</SelectItem>
                      <SelectItem value="product">Product Inquiries</SelectItem>
                      <SelectItem value="account">Account & Security</SelectItem>
                      <SelectItem value="general">General Support</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <label className="font-medium text-foreground">Priority</label>
                  <Select
                    value={priority}
                    onValueChange={(val) => setPriority(val as TicketPriority)}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Priority" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="low">Low</SelectItem>
                      <SelectItem value="normal">Normal</SelectItem>
                      <SelectItem value="high">High</SelectItem>
                      <SelectItem value="urgent">Urgent</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {orders.data && orders.data.length > 0 && (
                <div className="space-y-1">
                  <label className="font-medium text-foreground">Linked Order (Optional)</label>
                  <Select value={orderId} onValueChange={setOrderId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select relevant order..." />
                    </SelectTrigger>
                    <SelectContent>
                      {orders.data.map((o) => (
                        <SelectItem key={o.id} value={o.id}>
                          Order #{o.id.slice(0, 8)} ({o.order_status}) - {formatDate(o.created_at)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="space-y-1">
                <label className="font-medium text-foreground">Message *</label>
                <Textarea
                  rows={4}
                  placeholder="Provide detailed description of the request or inquiry..."
                  value={initialMessage}
                  onChange={(e) => setInitialMessage(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <label className="font-medium text-foreground">Photo Attachment (Optional)</label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => handleFileChange(e, false)}
                />
                {attachmentPreview ? (
                  <div className="flex items-center gap-2">
                    <img
                      src={attachmentPreview}
                      alt=""
                      className="h-14 w-14 rounded object-cover border"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setAttachmentFile(null);
                        setAttachmentPreview(null);
                      }}
                      className="text-destructive text-xs"
                    >
                      Remove
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full gap-2 text-xs"
                  >
                    <ImageIcon className="h-4 w-4" /> Add Image (PNG, JPG, WebP)
                  </Button>
                )}
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateModalOpen(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                disabled={!subject.trim() || !initialMessage.trim() || createTicket.isPending}
                onClick={() => createTicket.mutate()}
              >
                {createTicket.isPending ? "Submitting…" : "Create Ticket"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </AccountShell>
  );
}
