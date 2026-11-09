import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { FolderTree, Pencil, Plus, Power } from "lucide-react";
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
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { categoriesApi } from "@/lib/api/categories";
import { categoriesAdminApi } from "@/lib/api/products";
import type { Category } from "@/lib/types";

export const Route = createFileRoute("/control-center/categories")({
  component: AdminCategories,
});

function AdminCategories() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [parentId, setParentId] = useState("none");

  const categories = useQuery({
    queryKey: ["categories"],
    queryFn: () => categoriesApi.list(),
  });

  const categoryName = useMemo(() => {
    const map = new Map<string, string>();
    (categories.data ?? []).forEach((category) => map.set(category.id, category.name));
    return map;
  }, [categories.data]);

  const stats = useMemo(() => {
    const list = categories.data ?? [];
    return {
      total: list.length,
      active: list.filter((category) => category.is_active !== false).length,
      nested: list.filter((category) => !!category.parent_id).length,
    };
  }, [categories.data]);

  const resetForm = () => {
    setName("");
    setDescription("");
    setParentId("none");
    setEditing(null);
  };

  const openCreate = () => {
    resetForm();
    setOpen(true);
  };

  const openEdit = (category: Category) => {
    setEditing(category);
    setName(category.name);
    setDescription(category.description ?? "");
    setParentId(category.parent_id ?? "none");
    setOpen(true);
  };

  const save = useMutation({
    mutationFn: () => {
      const payload = {
        name: name.trim(),
        description: description.trim() || null,
        parent_id: parentId === "none" ? null : parentId,
      };
      return editing
        ? categoriesAdminApi.update(editing.id, payload)
        : categoriesAdminApi.create(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["categories"] });
      queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
      toast.success(editing ? "Category updated" : "Category created");
      setOpen(false);
      resetForm();
    },
    onError: (error: Error) => toast.error(error.message || "Could not save category"),
  });

  const toggleActive = useMutation({
    mutationFn: (category: Category) =>
      categoriesAdminApi.update(category.id, { is_active: category.is_active === false }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["categories"] });
      toast.success("Category status updated");
    },
    onError: (error: Error) => toast.error(error.message || "Could not update category"),
  });

  const onSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (name.trim().length < 2) {
      toast.error("Category name must be at least 2 characters");
      return;
    }
    save.mutate();
  };

  return (
    <>
      <div className="mx-auto max-w-5xl">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-3xl font-semibold">Categories</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Shape the catalog taxonomy customers browse. Categories can be nested.
            </p>
          </div>
          <Button onClick={openCreate}>
            <Plus className="mr-1 h-4 w-4" /> New category
          </Button>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-border/60 bg-card p-5">
            <FolderTree className="h-5 w-5 text-accent" />
            <div className="mt-4 text-xs uppercase tracking-wider text-muted-foreground">
              Total categories
            </div>
            <div className="mt-1 text-2xl font-semibold">{stats.total}</div>
          </div>
          <div className="rounded-2xl border border-border/60 bg-card p-5">
            <div className="text-xs uppercase tracking-wider text-muted-foreground">Active</div>
            <div className="mt-1 text-2xl font-semibold">{stats.active}</div>
            <p className="mt-1 text-xs text-muted-foreground">Visible in the catalog</p>
          </div>
          <div className="rounded-2xl border border-border/60 bg-card p-5">
            <div className="text-xs uppercase tracking-wider text-muted-foreground">
              Nested categories
            </div>
            <div className="mt-1 text-2xl font-semibold">{stats.nested}</div>
            <p className="mt-1 text-xs text-muted-foreground">Have a parent category</p>
          </div>
        </div>

        <div className="mt-6 overflow-hidden rounded-2xl border border-border/60 bg-card">
          {categories.isLoading ? (
            <Skeleton className="h-64 w-full" />
          ) : !categories.data?.length ? (
            <div className="p-12 text-center">
              <FolderTree className="mx-auto h-8 w-8 text-muted-foreground" />
              <p className="mt-3 text-sm text-muted-foreground">
                No categories yet. Create the first one.
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Parent</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {categories.data.map((category) => {
                  const active = category.is_active !== false;
                  return (
                    <TableRow key={category.id} className={active ? "" : "opacity-60"}>
                      <TableCell className="font-medium">{category.name}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {category.parent_id
                          ? (categoryName.get(category.parent_id) ?? "Unknown parent")
                          : "—"}
                      </TableCell>
                      <TableCell className="max-w-xs truncate text-sm text-muted-foreground">
                        {category.description || "—"}
                      </TableCell>
                      <TableCell>
                        <Badge variant={active ? "secondary" : "outline"}>
                          {active ? "Active" : "Inactive"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => openEdit(category)}
                          aria-label={`Edit ${category.name}`}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          disabled={toggleActive.isPending}
                          onClick={() => toggleActive.mutate(category)}
                          aria-label={active ? "Deactivate category" : "Activate category"}
                        >
                          <Power className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </div>
      </div>

      <Dialog
        open={open}
        onOpenChange={(value) => {
          setOpen(value);
          if (!value) resetForm();
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit category" : "New category"}</DialogTitle>
            <DialogDescription>
              {editing
                ? "Changes apply to the catalog immediately."
                : "Add a top-level category or nest it under an existing one."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="category-name">Name</Label>
              <Input
                id="category-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="e.g. Home & Kitchen"
                maxLength={100}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="category-description">Description</Label>
              <Textarea
                id="category-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Optional short description"
                maxLength={500}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Parent category</Label>
              <Select value={parentId} onValueChange={setParentId}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No parent (top level)</SelectItem>
                  {(categories.data ?? [])
                    .filter((category) => category.id !== editing?.id)
                    .map((category) => (
                      <SelectItem key={category.id} value={category.id}>
                        {category.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={save.isPending}>
                {save.isPending ? "Saving…" : editing ? "Save changes" : "Create category"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
