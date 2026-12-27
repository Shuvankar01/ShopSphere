import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { useState } from "react";
import { Plus, Pencil, Power, Image as ImageIcon, Trash2, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { bannersApi, type Banner, type BannerInput } from "@/lib/api/banners";
import { formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/control-center/banners")({
  component: AdminBanners,
});

function AdminBanners() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Banner | null>(null);

  const banners = useQuery({
    queryKey: ["admin-banners"],
    queryFn: () => bannersApi.list(false),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["admin-banners"] });
    qc.invalidateQueries({ queryKey: ["banners"] });
  };

  const save = useMutation({
    mutationFn: (v: BannerInput) => {
      const payload: BannerInput = {
        title: v.title.trim(),
        image_url: v.image_url?.trim() || null,
        link_url: v.link_url?.trim() || null,
        is_active: v.is_active ?? true,
        starts_at: v.starts_at || null,
        ends_at: v.ends_at || null,
      };
      return editing ? bannersApi.update(editing.id, payload) : bannersApi.create(payload);
    },
    onSuccess: () => {
      invalidate();
      toast.success(editing ? "Banner updated" : "Banner created");
      setOpen(false);
      setEditing(null);
    },
    onError: (e: Error) => toast.error(e.message || "Could not save banner"),
  });

  const toggleActive = useMutation({
    mutationFn: (b: Banner) => bannersApi.update(b.id, { is_active: !b.is_active }),
    onSuccess: () => {
      invalidate();
      toast.success("Banner status updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: (id: string) => bannersApi.remove(id),
    onSuccess: () => {
      invalidate();
      toast.success("Banner deleted");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Promotional Banners</h1>
          <p className="text-sm text-muted-foreground">
            Manage storefront promotional campaigns, schedules, and hero banners.
          </p>
        </div>
        <Dialog
          open={open}
          onOpenChange={(v) => {
            setOpen(v);
            if (!v) setEditing(null);
          }}
        >
          <DialogTrigger asChild>
            <Button
              className="gap-2"
              onClick={() => {
                setEditing(null);
                setOpen(true);
              }}
            >
              <Plus className="h-4 w-4" /> Add Banner
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>{editing ? "Edit Banner" : "New Promotional Banner"}</DialogTitle>
            </DialogHeader>
            <BannerForm
              initial={editing}
              onSubmit={(v) => save.mutate(v)}
              isPending={save.isPending}
            />
          </DialogContent>
        </Dialog>
      </div>

      <div className="rounded-xl border border-border/60 bg-card overflow-hidden">
        {banners.isLoading ? (
          <div className="p-6 space-y-3">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : (banners.data ?? []).length === 0 ? (
          <div className="py-12 text-center">
            <ImageIcon className="mx-auto h-12 w-12 text-muted-foreground/50" />
            <p className="mt-2 text-base font-semibold">No banners created yet</p>
            <p className="text-sm text-muted-foreground">
              Add hero or category promotional banners to feature on the storefront.
            </p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Banner</TableHead>
                <TableHead>Destination Link</TableHead>
                <TableHead>Schedule</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(banners.data ?? []).map((b) => (
                <TableRow key={b.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      {b.image_url ? (
                        <img
                          src={b.image_url}
                          alt={b.title}
                          className="h-10 w-16 object-cover rounded border border-border/50 bg-muted"
                        />
                      ) : (
                        <div className="h-10 w-16 rounded border border-dashed border-border flex items-center justify-center bg-muted/40 text-muted-foreground text-xs">
                          No image
                        </div>
                      )}
                      <div>
                        <p className="font-medium text-sm text-foreground">{b.title}</p>
                        <p className="text-xs text-muted-foreground">ID: {b.id.slice(0, 8)}...</p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    {b.link_url ? (
                      <a
                        href={b.link_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                      >
                        {b.link_url.length > 30 ? `${b.link_url.slice(0, 30)}...` : b.link_url}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : (
                      <span className="text-xs text-muted-foreground">None</span>
                    )}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {b.starts_at || b.ends_at ? (
                      <div>
                        {b.starts_at && <div>From: {formatDateTime(b.starts_at)}</div>}
                        {b.ends_at && <div>To: {formatDateTime(b.ends_at)}</div>}
                      </div>
                    ) : (
                      <span>Always active</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Badge variant={b.is_currently_active ? "default" : "secondary"}>
                        {b.is_currently_active ? "Live" : "Inactive"}
                      </Badge>
                      {!b.is_active && (
                        <span className="text-[10px] text-muted-foreground">(Disabled)</span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        title={b.is_active ? "Deactivate" : "Activate"}
                        onClick={() => toggleActive.mutate(b)}
                        disabled={toggleActive.isPending}
                      >
                        <Power
                          className={`h-4 w-4 ${b.is_active ? "text-emerald-600" : "text-muted-foreground"}`}
                        />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setEditing(b);
                          setOpen(true);
                        }}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive hover:text-destructive"
                        onClick={() => {
                          if (confirm(`Delete banner "${b.title}"?`)) {
                            remove.mutate(b.id);
                          }
                        }}
                        disabled={remove.isPending}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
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

function BannerForm({
  initial,
  onSubmit,
  isPending,
}: {
  initial: Banner | null;
  onSubmit: (v: BannerInput) => void;
  isPending: boolean;
}) {
  const { register, handleSubmit, watch, setValue } = useForm<BannerInput>({
    defaultValues: {
      title: initial?.title ?? "",
      image_url: initial?.image_url ?? "",
      link_url: initial?.link_url ?? "",
      is_active: initial?.is_active ?? true,
      starts_at: initial?.starts_at ? initial.starts_at.slice(0, 16) : "",
      ends_at: initial?.ends_at ? initial.ends_at.slice(0, 16) : "",
    },
  });

  const isActive = watch("is_active");

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="banner-title">Title *</Label>
        <Input
          id="banner-title"
          placeholder="e.g. Summer Electronics Sale"
          {...register("title", { required: true })}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="banner-image">Image URL</Label>
        <Input
          id="banner-image"
          placeholder="/placeholder.png or WebP/JPG URL"
          {...register("image_url")}
        />
        <p className="text-[11px] text-muted-foreground">
          Must be WebP, JPG, or PNG (raster format; SVG/video prohibited).
        </p>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="banner-link">Destination Link</Label>
        <Input
          id="banner-link"
          placeholder="/products or /categories/electronics"
          {...register("link_url")}
        />
        <p className="text-[11px] text-muted-foreground">
          Relative path or HTTP/HTTPS URL. Safe protocols only.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="banner-starts">Start Date (UTC)</Label>
          <Input id="banner-starts" type="datetime-local" {...register("starts_at")} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="banner-ends">End Date (UTC)</Label>
          <Input id="banner-ends" type="datetime-local" {...register("ends_at")} />
        </div>
      </div>

      <div className="flex items-center justify-between rounded-lg border p-3">
        <div>
          <p className="text-sm font-medium">Active Status</p>
          <p className="text-xs text-muted-foreground">Enable banner display on storefront</p>
        </div>
        <Switch checked={isActive} onCheckedChange={(val) => setValue("is_active", val)} />
      </div>

      <Button type="submit" className="w-full" disabled={isPending}>
        {isPending ? "Saving..." : initial ? "Update Banner" : "Create Banner"}
      </Button>
    </form>
  );
}
