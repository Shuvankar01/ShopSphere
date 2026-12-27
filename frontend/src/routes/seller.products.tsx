import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Plus,
  Pencil,
  Trash2,
  Upload,
  ImagePlus,
  X,
  Star,
  ArrowLeft,
  ArrowRight,
  Link2,
} from "lucide-react";
import { toast } from "sonner";
import type { z } from "zod";
import { SellerShell } from "@/components/layout/SellerShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { PremiumBadge } from "@/components/ui/premium";
import { RequireAuth } from "@/lib/auth/RequireAuth";
import {
  brandsAdminApi,
  catalogRequestsApi,
  categoriesAdminApi,
  productsApi,
  type ProductInput,
} from "@/lib/api/products";
import { categoriesApi } from "@/lib/api/categories";
import { brandsApi } from "@/lib/api/brands";
import { productSchema, variantSchema } from "@/lib/schemas";
import { discountPercent, formatCurrency } from "@/lib/format";
import { resolveImageUrl } from "@/lib/media";
import type { Brand, Category, Product, ProductImage, ProductVariant } from "@/lib/types";
import { useAuth } from "@/lib/auth/AuthContext";

export const Route = createFileRoute("/seller/products")({
  component: () => (
    <RequireAuth roles={["seller", "admin"]}>
      <SellerProducts />
    </RequireAuth>
  ),
});

type FormValues = z.infer<typeof productSchema>;
type VariantValues = z.infer<typeof variantSchema>;

const MAX_PRODUCT_IMAGES = 5;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

function SellerProducts() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);

  const products = useQuery({
    queryKey: ["seller-products", user?.id],
    // Auth + include_inactive: the server scopes the list to the caller's own
    // catalog and includes soft-deleted (inactive) products so they can be
    // restored. For sellers a client-supplied seller_id is overridden; for
    // admins it keeps the page scoped to their own listings.
    queryFn: () => productsApi.list({ limit: 100, include_inactive: true, seller_id: user?.id }),
    enabled: !!user?.id,
  });
  const categories = useQuery({ queryKey: ["categories"], queryFn: () => categoriesApi.list() });
  const brands = useQuery({ queryKey: ["brands"], queryFn: () => brandsApi.list() });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["seller-products"] });
    qc.invalidateQueries({ queryKey: ["products"] });
    qc.invalidateQueries({ queryKey: ["categories"] });
    qc.invalidateQueries({ queryKey: ["brands"] });
  };

  const createOrUpdate = useMutation({
    mutationFn: async (v: FormValues) => {
      // Normalize blank optional strings to null so the backend clears them
      // (an empty string would clash with the products.sku unique index).
      const payload: ProductInput = {
        ...v,
        sku: v.sku?.trim() ? v.sku.trim() : null,
        specifications: v.specifications?.trim() ? v.specifications : null,
        image_url: v.image_url?.trim() ? v.image_url : null,
        mrp: v.mrp ?? null,
        brand_id: v.brand_id || null,
      };
      const product = editing
        ? await productsApi.update(editing.id, payload)
        : await productsApi.create(payload);
      return { product, created: !editing };
    },
    onSuccess: ({ product, created }) => {
      invalidate();
      if (created) {
        // Stay in the dialog as an edit session so the seller can add gallery
        // images (which require the product id) without opening it again.
        setEditing(product);
        toast.success("Product created — add gallery images below");
      } else {
        setOpen(false);
        setEditing(null);
        toast.success("Product updated");
      }
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: (id: string) => productsApi.remove(id),
    onSuccess: () => {
      invalidate();
      toast.success("Product deleted");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const toggleActive = useMutation({
    mutationFn: (p: Product) => productsApi.update(p.id, { is_active: !p.is_active }),
    onSuccess: () => {
      invalidate();
      toast.success("Product status updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <SellerShell>
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-semibold tracking-tight">Manage products</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Create, edit, and remove your listings. Prices are in INR.
            </p>
          </div>
          <Dialog
            open={open}
            onOpenChange={(o) => {
              setOpen(o);
              if (!o) setEditing(null);
            }}
          >
            <DialogTrigger asChild>
              <Button onClick={() => setEditing(null)}>
                <Plus className="mr-1 h-4 w-4" /> New product
              </Button>
            </DialogTrigger>
            <ProductDialog
              key={editing?.id ?? "new"}
              editing={editing}
              categories={categories.data ?? []}
              brands={brands.data ?? []}
              isAdmin={user?.role === "admin"}
              onSubmit={(v) => createOrUpdate.mutate(v)}
              loading={createOrUpdate.isPending}
            />
          </Dialog>
        </div>

        <div className="mt-8 overflow-hidden rounded-2xl border border-border/60 bg-card">
          {products.isLoading ? (
            <Skeleton className="h-64 w-full" />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Brand</TableHead>
                    <TableHead>SKU</TableHead>
                    <TableHead className="text-right">Selling price</TableHead>
                    <TableHead className="text-right">MRP</TableHead>
                    <TableHead className="text-right">Discount</TableHead>
                    <TableHead className="text-right">Stock</TableHead>
                    <TableHead className="text-center">Images</TableHead>
                    <TableHead className="text-center">Active</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {products.data?.items.map((p) => {
                    const discount = p.discount_percentage ?? discountPercent(p.price, p.mrp);
                    const image = resolveImageUrl(p.images?.[0]?.url || p.image_url);
                    return (
                      <TableRow key={p.id}>
                        <TableCell>
                          <div className="flex min-w-48 items-center gap-3">
                            <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-muted">
                              {image ? (
                                <img src={image} alt="" className="h-full w-full object-cover" />
                              ) : (
                                <div className="flex h-full items-center justify-center">
                                  <ImagePlus className="h-4 w-4 text-muted-foreground" />
                                </div>
                              )}
                            </div>
                            <span className="font-medium">{p.name}</span>
                          </div>
                        </TableCell>
                        <TableCell>{p.category?.name ?? "—"}</TableCell>
                        <TableCell>{p.brand?.name ?? "—"}</TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {p.sku || "—"}
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          {formatCurrency(p.price)}
                        </TableCell>
                        <TableCell className="text-right text-muted-foreground">
                          {p.mrp != null ? formatCurrency(p.mrp) : "—"}
                        </TableCell>
                        <TableCell className="text-right">
                          {discount != null ? (
                            <PremiumBadge variant="outline" size="sm">
                              {discount}%
                            </PremiumBadge>
                          ) : (
                            "—"
                          )}
                        </TableCell>
                        <TableCell className="text-right">{p.stock}</TableCell>
                        <TableCell className="text-center">{p.images?.length ?? 0}</TableCell>
                        <TableCell className="text-center">
                          <Switch
                            checked={p.is_active}
                            onCheckedChange={() => toggleActive.mutate(p)}
                            disabled={toggleActive.isPending}
                            aria-label={`Toggle ${p.name}`}
                          />
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => {
                              setEditing(p);
                              setOpen(true);
                            }}
                            aria-label={`Edit ${p.name}`}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => {
                              if (confirm(`Delete ${p.name}?`)) remove.mutate(p.id);
                            }}
                            aria-label={`Delete ${p.name}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {products.data?.items.length === 0 && (
                    <TableRow>
                      <TableCell
                        colSpan={11}
                        className="py-12 text-center text-sm text-muted-foreground"
                      >
                        No products yet. Create your first listing.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      </div>
    </SellerShell>
  );
}

function ProductDialog({
  editing,
  categories,
  brands,
  isAdmin,
  onSubmit,
  loading,
}: {
  editing: Product | null;
  categories: Category[];
  brands: Brand[];
  isAdmin: boolean;
  onSubmit: (v: FormValues) => void;
  loading: boolean;
}) {
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(productSchema),
    defaultValues: editing
      ? {
          name: editing.name,
          description: editing.description,
          sku: editing.sku ?? "",
          price: editing.price,
          mrp: editing.mrp ?? undefined,
          stock: editing.stock,
          image_url: editing.image_url ?? undefined,
          specifications: editing.specifications ?? "",
          category_id: editing.category_id,
          brand_id: editing.brand_id ?? undefined,
        }
      : {
          stock: 0,
          price: 0,
          sku: "",
          specifications: "",
          description: "",
          name: "",
        },
  });

  const price = watch("price");
  const mrp = watch("mrp");
  const computedDiscount = discountPercent(price, mrp);

  return (
    <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
      <DialogHeader>
        <DialogTitle>{editing ? "Edit product" : "New product"}</DialogTitle>
      </DialogHeader>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="space-y-1.5">
          <Label>Name</Label>
          <Input {...register("name")} />
          {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
        </div>
        <div className="space-y-1.5">
          <Label>Description</Label>
          <Textarea
            rows={5}
            {...register("description")}
            placeholder="Describe materials, features, and what makes this product useful."
          />
          {errors.description && (
            <p className="text-xs text-destructive">{errors.description.message}</p>
          )}
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label>SKU</Label>
            <Input {...register("sku")} placeholder="Optional" />
          </div>
          <div className="space-y-1.5">
            <Label>Selling price (INR)</Label>
            <Input
              type="number"
              step="0.01"
              min="0.01"
              {...register("price", { valueAsNumber: true })}
            />
            {errors.price && <p className="text-xs text-destructive">{errors.price.message}</p>}
          </div>
          <div className="space-y-1.5">
            <Label>MRP (INR)</Label>
            <Input
              type="number"
              step="0.01"
              min="0.01"
              {...register("mrp", { valueAsNumber: true })}
              placeholder="Optional list price"
            />
            {errors.mrp && <p className="text-xs text-destructive">{errors.mrp.message}</p>}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Discount</Label>
            <div className="flex h-9 items-center rounded-md border border-input bg-muted/30 px-3 text-sm">
              {computedDiscount != null ? `${computedDiscount}% off MRP` : "No MRP discount"}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Calculated from MRP and selling price.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label>Stock</Label>
            <Input type="number" min="0" {...register("stock", { valueAsNumber: true })} />
            {errors.stock && <p className="text-xs text-destructive">{errors.stock.message}</p>}
            {editing && editing.variants.some((v) => v.is_active) && (
              <p className="text-[11px] text-muted-foreground">
                Active variants control stock; adjust stock on each variant.
              </p>
            )}
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cover-image-url">Cover image URL (optional)</Label>
          <Input
            id="cover-image-url"
            {...register("image_url")}
            placeholder="https://example.com/image.jpg or /images/..."
          />
          {!watch("image_url")?.trim() ? (
            <div className="flex items-start gap-2 rounded-lg border border-dashed border-border bg-muted/30 p-2.5 text-xs text-muted-foreground">
              <ImagePlus className="mt-0.5 h-4 w-4 shrink-0 opacity-70" />
              <span>
                No cover image set — this product will save normally as a seller/admin listing.
                Customer-facing discovery shelves only display products that have at least one
                image.
              </span>
            </div>
          ) : (
            <p className="text-[11px] text-muted-foreground">
              Provide a valid http(s) URL or local path starting with /. Leave blank to add images
              later.
            </p>
          )}
          {errors.image_url && (
            <p className="text-xs text-destructive">{errors.image_url.message}</p>
          )}
        </div>

        <SpecEditor
          value={watch("specifications") ?? ""}
          onChange={(next) => setValue("specifications", next, { shouldValidate: true })}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <TaxonomyField
            label="Category"
            kind="category"
            items={categories.map((c) => ({ id: c.id, name: c.name }))}
            value={watch("category_id")}
            onChange={(id) => setValue("category_id", id, { shouldValidate: true })}
            onCreated={(id) => setValue("category_id", id, { shouldValidate: true })}
            isAdmin={isAdmin}
          />
          <TaxonomyField
            label="Brand"
            kind="brand"
            items={brands.filter((b) => b.is_active).map((b) => ({ id: b.id, name: b.name }))}
            value={watch("brand_id")}
            onChange={(id) => setValue("brand_id", id === "none" ? undefined : id)}
            onCreated={(id) => setValue("brand_id", id)}
            isAdmin={isAdmin}
            allowNone
          />
        </div>
        {errors.category_id && (
          <p className="text-xs text-destructive">{errors.category_id.message}</p>
        )}

        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? "Saving…" : editing ? "Save changes" : "Create product"}
        </Button>
      </form>

      {editing && (
        <>
          <ImageManager product={editing} />
          <VariantManager product={editing} />
        </>
      )}
      {!editing && (
        <p className="border-t border-border/60 pt-4 text-xs text-muted-foreground">
          Save the product first, then add up to 5 gallery images in this dialog.
        </p>
      )}
    </DialogContent>
  );
}

// ---------------------------------------------------------------------------
// Category / brand picker with seller request + admin create flows
// ---------------------------------------------------------------------------

function TaxonomyField({
  label,
  kind,
  items,
  value,
  onChange,
  onCreated,
  isAdmin,
  allowNone = false,
}: {
  label: string;
  kind: "category" | "brand";
  items: { id: string; name: string }[];
  value?: string | null;
  onChange: (id: string) => void;
  onCreated: (id: string) => void;
  isAdmin: boolean;
  allowNone?: boolean;
}) {
  const qc = useQueryClient();
  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  const pending = useQuery({
    queryKey: ["catalog-requests", "pending"],
    queryFn: () => catalogRequestsApi.list("pending"),
  });
  const pendingForKind = pending.data?.filter((r) => r.request_type === kind) ?? [];

  const create = useMutation({
    mutationFn: async () => {
      if (isAdmin) {
        const created =
          kind === "category"
            ? await categoriesAdminApi.create({ name, description: description || null })
            : await brandsAdminApi.create({ name, description: description || null });
        return created;
      }
      return catalogRequestsApi.create({
        request_type: kind,
        name,
        description: description || null,
      });
    },
    onSuccess: (result) => {
      const createdId = "id" in result ? result.id : null;
      toast.success(
        isAdmin
          ? `${label} created`
          : `Request sent. An admin must approve this ${kind} before it appears.`,
      );
      setFormOpen(false);
      setName("");
      setDescription("");
      if (createdId && isAdmin) {
        qc.invalidateQueries({ queryKey: [kind === "category" ? "categories" : "brands"] });
        onCreated(createdId);
      }
      qc.invalidateQueries({ queryKey: ["catalog-requests"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <Label>{label}</Label>
        <button
          type="button"
          className="text-xs font-medium text-accent hover:underline"
          onClick={() => setFormOpen((v) => !v)}
        >
          {isAdmin ? `Add ${kind}` : `Request new ${kind}`}
        </button>
      </div>
      <Select value={value ?? (allowNone ? "none" : "")} onValueChange={onChange}>
        <SelectTrigger>
          <SelectValue placeholder={`Select ${kind}`} />
        </SelectTrigger>
        <SelectContent>
          {allowNone && <SelectItem value="none">No brand</SelectItem>}
          {items.map((item) => (
            <SelectItem key={item.id} value={item.id}>
              {item.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {formOpen && (
        <div className="mt-2 space-y-2 rounded-lg border border-border/60 bg-muted/20 p-3">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={`New ${kind} name`}
            maxLength={100}
          />
          <Textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional description"
          />
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              disabled={create.isPending || name.trim().length < 2}
              onClick={() => create.mutate()}
            >
              {create.isPending ? "Sending…" : isAdmin ? `Create ${kind}` : "Send request"}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      {!isAdmin && pendingForKind.length > 0 && (
        <p className="text-[11px] text-muted-foreground">
          Pending: {pendingForKind.map((r) => r.name).join(", ")}
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Dynamic seller key/value specifications
// ---------------------------------------------------------------------------

interface SpecRow {
  group: string;
  key: string;
  value: string;
}

function specsToRows(raw: string | null | undefined): SpecRow[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return [];
    const rows: SpecRow[] = [];
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (value && typeof value === "object" && !Array.isArray(value)) {
        for (const [childKey, childValue] of Object.entries(value as Record<string, unknown>)) {
          if (childValue == null) continue;
          rows.push({ group: key, key: childKey, value: String(childValue) });
        }
      } else if (value != null) {
        rows.push({ group: "", key, value: String(value) });
      }
    }
    return rows;
  } catch {
    return [];
  }
}

function rowsToSpecs(rows: SpecRow[]): string {
  const flat: Record<string, string> = {};
  const grouped: Record<string, Record<string, string>> = {};
  for (const row of rows) {
    const key = row.key.trim();
    const value = row.value.trim();
    const group = row.group.trim();
    if (!key || !value) continue;
    if (group) {
      if (!grouped[group]) grouped[group] = {};
      grouped[group][key] = value;
    } else {
      flat[key] = value;
    }
  }
  const result = { ...flat, ...grouped };
  return Object.keys(result).length > 0 ? JSON.stringify(result) : "";
}

function SpecEditor({ value, onChange }: { value: string; onChange: (next: string) => void }) {
  const [rows, setRows] = useState<SpecRow[]>(() => specsToRows(value));

  const update = (next: SpecRow[]) => {
    setRows(next);
    onChange(rowsToSpecs(next));
  };

  return (
    <div className="space-y-2 rounded-xl border border-border/60 p-3">
      <div className="flex items-center justify-between">
        <Label>Specifications</Label>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="gap-1"
          onClick={() => update([...rows, { group: "", key: "", value: "" }])}
        >
          <Plus className="h-3.5 w-3.5" /> Add row
        </Button>
      </div>
      {rows.length === 0 && (
        <p className="text-xs text-muted-foreground">
          Add key/value rows. Use an optional group (e.g. Display) to create a section on the
          product page.
        </p>
      )}
      {rows.map((row, index) => (
        <div key={index} className="grid gap-2 sm:grid-cols-[0.8fr_1fr_1.2fr_auto]">
          <Input
            value={row.group}
            placeholder="Group (optional)"
            onChange={(e) => {
              const next = [...rows];
              next[index] = { ...next[index], group: e.target.value };
              update(next);
            }}
          />
          <Input
            value={row.key}
            placeholder="Key"
            onChange={(e) => {
              const next = [...rows];
              next[index] = { ...next[index], key: e.target.value };
              update(next);
            }}
          />
          <Input
            value={row.value}
            placeholder="Value"
            onChange={(e) => {
              const next = [...rows];
              next[index] = { ...next[index], value: e.target.value };
              update(next);
            }}
          />
          <Button
            type="button"
            size="icon"
            variant="ghost"
            onClick={() => update(rows.filter((_, i) => i !== index))}
            aria-label="Remove specification"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Product gallery: upload, preview, reorder, cover, remove
// ---------------------------------------------------------------------------

function ImageManager({ product }: { product: Product }) {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ file: File; preview: string }[]>([]);
  const [url, setUrl] = useState("");
  const pendingRef = useRef(pending);
  pendingRef.current = pending;

  const imagesQuery = useQuery({
    queryKey: ["product-images", product.id],
    queryFn: () => productsApi.listImages(product.id),
  });
  const images = useMemo(
    () => [...(imagesQuery.data ?? [])].sort((a, b) => a.sort_order - b.sort_order),
    [imagesQuery.data],
  );

  useEffect(
    () => () => {
      for (const item of pendingRef.current) URL.revokeObjectURL(item.preview);
    },
    [],
  );

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["product-images", product.id] });
    qc.invalidateQueries({ queryKey: ["seller-products"] });
    qc.invalidateQueries({ queryKey: ["product", product.id] });
  };

  const upload = useMutation({
    mutationFn: async (files: File[]) => {
      for (const file of files) {
        await productsApi.uploadImage(product.id, file);
      }
    },
    onSuccess: () => {
      for (const item of pending) URL.revokeObjectURL(item.preview);
      setPending([]);
      toast.success("Images uploaded");
      invalidate();
    },
    onError: (e: Error) => {
      toast.error(e.message);
      invalidate();
    },
  });

  const removeImage = useMutation({
    mutationFn: (imageId: string) => productsApi.deleteImage(product.id, imageId),
    onSuccess: () => {
      toast.success("Image removed");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const reorder = useMutation({
    mutationFn: ({ ids, primary }: { ids: string[]; primary?: string | null }) =>
      productsApi.reorderImages(product.id, ids, primary ?? null),
    onSuccess: () => invalidate(),
    onError: (e: Error) => toast.error(e.message),
  });

  const addUrl = useMutation({
    mutationFn: () => {
      let parsed: URL;
      try {
        parsed = new URL(url);
      } catch {
        throw new Error("Enter a valid http(s) image URL");
      }
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        throw new Error("Image URL must start with http:// or https://");
      }
      return productsApi.addImage(product.id, { url });
    },
    onSuccess: () => {
      setUrl("");
      toast.success("Image added");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remaining = MAX_PRODUCT_IMAGES - images.length;
  const canAddPending = remaining - pending.length;

  const pickFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    if (canAddPending <= 0) {
      toast.error(`A product can have at most ${MAX_PRODUCT_IMAGES} images`);
      return;
    }
    const accepted: { file: File; preview: string }[] = [];
    for (const file of Array.from(files).slice(0, canAddPending)) {
      if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
        toast.error(`${file.name}: use JPEG, PNG or WebP`);
        continue;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        toast.error(`${file.name}: image must be 5 MB or smaller`);
        continue;
      }
      accepted.push({ file, preview: URL.createObjectURL(file) });
    }
    if (accepted.length > 0) setPending((prev) => [...prev, ...accepted]);
  };

  const removePending = (index: number) => {
    setPending((prev) => {
      const next = [...prev];
      const [removed] = next.splice(index, 1);
      if (removed) URL.revokeObjectURL(removed.preview);
      return next;
    });
  };

  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= images.length) return;
    const next = [...images];
    [next[index], next[target]] = [next[target], next[index]];
    reorder.mutate({ ids: next.map((img) => img.id) });
  };

  return (
    <div className="border-t border-border/60 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">Images</h3>
          <p className="text-xs text-muted-foreground">
            {images.length} of {MAX_PRODUCT_IMAGES} · first image is the cover
          </p>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className="hidden"
          onChange={(e) => {
            pickFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="gap-1.5"
          disabled={remaining <= 0}
          onClick={() => fileRef.current?.click()}
        >
          <Upload className="h-3.5 w-3.5" /> Select images
        </Button>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {images.map((img: ProductImage, index) => (
          <div
            key={img.id}
            className="group relative overflow-hidden rounded-lg border border-border/60 bg-muted"
          >
            <img
              src={resolveImageUrl(img.url)}
              alt={img.alt_text ?? ""}
              className="aspect-square w-full object-cover"
            />
            {index === 0 && (
              <span className="absolute left-1 top-1 inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-[10px] font-semibold text-accent-foreground">
                <Star className="h-2.5 w-2.5 fill-current" /> Cover
              </span>
            )}
            <div className="absolute inset-x-0 bottom-0 flex justify-center gap-1 bg-background/90 p-1 opacity-0 transition-opacity group-hover:opacity-100">
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-6 w-6"
                disabled={index === 0 || reorder.isPending}
                onClick={() => reorder.mutate({ ids: images.map((i) => i.id), primary: img.id })}
                aria-label="Set as cover"
              >
                <Star className="h-3 w-3" />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-6 w-6"
                disabled={index === 0 || reorder.isPending}
                onClick={() => move(index, -1)}
                aria-label="Move image left"
              >
                <ArrowLeft className="h-3 w-3" />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-6 w-6"
                disabled={index === images.length - 1 || reorder.isPending}
                onClick={() => move(index, 1)}
                aria-label="Move image right"
              >
                <ArrowRight className="h-3 w-3" />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-6 w-6"
                disabled={removeImage.isPending}
                onClick={() => removeImage.mutate(img.id)}
                aria-label="Delete image"
              >
                <X className="h-3 w-3" />
              </Button>
            </div>
          </div>
        ))}

        {pending.map((item, index) => (
          <div
            key={item.preview}
            className="group relative overflow-hidden rounded-lg border border-dashed border-accent/60"
          >
            <img src={item.preview} alt="" className="aspect-square w-full object-cover" />
            <span className="absolute left-1 top-1 rounded-full bg-background/90 px-2 py-0.5 text-[10px] font-medium">
              New
            </span>
            <button
              type="button"
              className="absolute right-1 top-1 rounded-full bg-background/90 p-1 opacity-0 transition-opacity group-hover:opacity-100"
              onClick={() => removePending(index)}
              aria-label="Remove selected image"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        ))}

        {images.length === 0 && pending.length === 0 && (
          <div className="col-span-full flex items-center gap-2 rounded-lg border border-dashed border-border p-4 text-xs text-muted-foreground">
            <ImagePlus className="h-4 w-4" /> No images yet. Select up to {MAX_PRODUCT_IMAGES} JPEG,
            PNG or WebP files (5 MB each).
          </div>
        )}
      </div>

      {pending.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            className="gap-1.5"
            disabled={upload.isPending}
            onClick={() => upload.mutate(pending.map((item) => item.file))}
          >
            <Upload className="h-3.5 w-3.5" />
            {upload.isPending ? "Uploading…" : `Upload ${pending.length} image(s)`}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={upload.isPending}
            onClick={() => {
              for (const item of pending) URL.revokeObjectURL(item.preview);
              setPending([]);
            }}
          >
            Clear
          </Button>
        </div>
      )}

      {images.length < MAX_PRODUCT_IMAGES && (
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <div className="min-w-52 flex-1 space-y-1.5">
            <Label className="text-xs">Or add an image URL</Label>
            <Input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com/image.jpg"
            />
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="gap-1.5"
            disabled={addUrl.isPending || !url.trim()}
            onClick={() => addUrl.mutate()}
          >
            <Link2 className="h-3.5 w-3.5" /> Add URL
          </Button>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Variants
// ---------------------------------------------------------------------------

function VariantManager({ product }: { product: Product }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editingVariant, setEditingVariant] = useState<ProductVariant | null>(null);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["seller-products"] });
    qc.invalidateQueries({ queryKey: ["product", product.id] });
  };

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<VariantValues>({
    resolver: zodResolver(variantSchema),
    defaultValues: { sku: "", name: "", price_override: undefined, stock: 0, attributes: "" },
  });

  const save = useMutation({
    mutationFn: (v: VariantValues) => {
      // Blank optional fields are sent as null so the backend clears them
      // (empty overrides/attributes would otherwise be dropped by exclude_unset).
      const payload = {
        ...v,
        price_override: v.price_override == null ? null : v.price_override,
        attributes: v.attributes?.trim() ? v.attributes : null,
      };
      return editingVariant
        ? productsApi.updateVariant(product.id, editingVariant.id, payload)
        : productsApi.createVariant(product.id, payload);
    },
    onSuccess: () => {
      toast.success(editingVariant ? "Variant updated" : "Variant created");
      invalidate();
      setOpen(false);
      setEditingVariant(null);
      reset();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: (variantId: string) => productsApi.deleteVariant(product.id, variantId),
    onSuccess: () => {
      toast.success("Variant deleted");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="border-t border-border/60 pt-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">Variants</h3>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5"
              onClick={() => {
                setEditingVariant(null);
                reset({ sku: "", name: "", price_override: undefined, stock: 0, attributes: "" });
              }}
            >
              <Plus className="h-3.5 w-3.5" /> Add variant
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>{editingVariant ? "Edit variant" : "New variant"}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit((v) => save.mutate(v))} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>SKU</Label>
                  <Input {...register("sku")} />
                  {errors.sku && <p className="text-xs text-destructive">{errors.sku.message}</p>}
                </div>
                <div className="space-y-1.5">
                  <Label>Name</Label>
                  <Input {...register("name")} placeholder="e.g. Size L" />
                  {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Price override (INR)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    {...register("price_override", { valueAsNumber: true })}
                    placeholder="Uses product price"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Stock</Label>
                  <Input type="number" {...register("stock", { valueAsNumber: true })} />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Attributes</Label>
                <Input {...register("attributes")} placeholder='{"Size": "L", "Color": "Red"}' />
                {errors.attributes && (
                  <p className="text-xs text-destructive">{errors.attributes.message}</p>
                )}
              </div>
              <Button type="submit" className="w-full" disabled={save.isPending}>
                {save.isPending ? "Saving…" : editingVariant ? "Save changes" : "Create variant"}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>
      <div className="mt-3 space-y-2">
        {product.variants.length === 0 && (
          <p className="text-xs text-muted-foreground">
            Variants let you track stock per option. Product stock is the sum of active variants.
          </p>
        )}
        {product.variants.map((v) => (
          <div
            key={v.id}
            className={`flex items-center justify-between rounded-lg border border-border/60 px-3 py-2 text-sm ${
              v.is_active ? "" : "opacity-50"
            }`}
          >
            <div>
              <span className="font-medium">{v.name}</span>
              <span className="ml-2 font-mono text-xs text-muted-foreground">{v.sku}</span>
              {!v.is_active && <span className="ml-2 text-xs text-muted-foreground">inactive</span>}
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs text-muted-foreground">
                {v.stock} in stock
                {v.price_override != null && ` · ${formatCurrency(v.price_override)}`}
              </span>
              <Button
                size="icon"
                variant="ghost"
                className="h-7 w-7"
                onClick={() => {
                  setEditingVariant(v);
                  setOpen(true);
                  reset({
                    sku: v.sku,
                    name: v.name,
                    price_override: v.price_override ?? undefined,
                    stock: v.stock,
                    attributes: v.attributes ?? "",
                  });
                }}
              >
                <Pencil className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="h-7 w-7"
                onClick={() => {
                  if (confirm(`Delete variant ${v.name}?`)) remove.mutate(v.id);
                }}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
