"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { CATEGORY_COLORS, type CategoryColor } from "@medstore/contracts";
import { deleteCategoryAction, saveCategoryAction, seedDefaultCategoriesAction } from "@/app/actions/stock";
import { IconEdit, IconMore, IconPlus, IconSearch, IconTag, IconTrash, IconX } from "@/components/icons";
import { toast, useRun } from "@/lib/client";

export interface CategoryItem {
  id: string | null;
  name: string;
  description: string | null;
  color: string;
  count: number;
}

export const CATEGORY_TILE: Record<string, { bg: string; fg: string; ring: string; label: string }> = {
  blue: { bg: "bg-sky-100 dark:bg-sky-500/20", fg: "text-sky-600 dark:text-sky-300", ring: "bg-sky-500", label: "Blue" },
  rose: { bg: "bg-rose-100 dark:bg-rose-500/20", fg: "text-rose-600 dark:text-rose-300", ring: "bg-rose-500", label: "Rose" },
  pink: { bg: "bg-pink-100 dark:bg-pink-500/20", fg: "text-pink-600 dark:text-pink-300", ring: "bg-pink-500", label: "Pink" },
  amber: { bg: "bg-amber-100 dark:bg-amber-500/20", fg: "text-amber-600 dark:text-amber-300", ring: "bg-amber-500", label: "Amber" },
  cyan: { bg: "bg-cyan-100 dark:bg-cyan-500/20", fg: "text-cyan-600 dark:text-cyan-300", ring: "bg-cyan-500", label: "Cyan" },
  violet: { bg: "bg-violet-100 dark:bg-violet-500/20", fg: "text-violet-600 dark:text-violet-300", ring: "bg-violet-500", label: "Violet" },
  emerald: { bg: "bg-emerald-100 dark:bg-emerald-500/20", fg: "text-emerald-600 dark:text-emerald-300", ring: "bg-emerald-500", label: "Emerald" },
  orange: { bg: "bg-orange-100 dark:bg-orange-500/20", fg: "text-orange-600 dark:text-orange-300", ring: "bg-orange-500", label: "Orange" },
  lime: { bg: "bg-lime-100 dark:bg-lime-500/20", fg: "text-lime-700 dark:text-lime-300", ring: "bg-lime-500", label: "Lime" },
  slate: { bg: "bg-slate-200 dark:bg-slate-500/25", fg: "text-slate-700 dark:text-slate-300", ring: "bg-slate-500", label: "Slate" },
};

export function CategoriesClient({ initial, canEdit }: { initial: CategoryItem[]; canEdit: boolean }) {
  const { run, pending } = useRun();
  const [q, setQ] = useState("");
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [modal, setModal] = useState<{ open: boolean; item?: CategoryItem }>({ open: false });
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState<CategoryColor>("blue");

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return initial;
    return initial.filter((c) => c.name.toLowerCase().includes(term) || (c.description ?? "").toLowerCase().includes(term));
  }, [initial, q]);

  const openAdd = () => {
    setName("");
    setDescription("");
    setColor("blue");
    setModal({ open: true });
    setMenuFor(null);
  };

  const openEdit = (item: CategoryItem) => {
    setName(item.name);
    setDescription(item.description ?? "");
    setColor((CATEGORY_COLORS.includes(item.color as CategoryColor) ? item.color : "blue") as CategoryColor);
    setModal({ open: true, item });
    setMenuFor(null);
  };

  return (
    <div className="space-y-5">
      {/* Header matching PharmaLy Screenshot 2 */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Categories</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Organize medicines into categories ({initial.length} {initial.length === 1 ? "category" : "categories"})
          </p>
        </div>
        {canEdit ? (
          <div className="flex flex-wrap items-center gap-2">
            {initial.length < 5 ? (
              <button
                type="button"
                className="btn"
                disabled={pending}
                onClick={() =>
                  void run(() => seedDefaultCategoriesAction(), {
                    success: "Common categories added",
                  })
                }
              >
                Add common categories
              </button>
            ) : null}
            <button type="button" className="btn btn-primary" onClick={openAdd}>
              <IconPlus className="h-4 w-4" />
              Add Category
            </button>
          </div>
        ) : null}
      </div>

      {/* Search toolbar card */}
      <div className="card p-4">
        <div className="relative">
          <IconSearch className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search categories..."
            aria-label="Search categories"
            className="input h-10 pl-10"
          />
        </div>
      </div>

      {/* 3-column Category cards grid */}
      {filtered.length === 0 ? (
        <div className="card px-6 py-14 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-muted text-muted-foreground">
            <IconTag className="h-6 w-6" />
          </div>
          <div className="font-semibold text-foreground">{q ? "No matching categories" : "No categories yet"}</div>
          <p className="mt-1 text-sm text-muted-foreground">
            {q ? "Try a different search word." : "Add your own category or load common pharmacy categories in one click."}
          </p>
          {canEdit && !q ? (
            <div className="mt-4 flex justify-center gap-2">
              <button
                type="button"
                className="btn"
                disabled={pending}
                onClick={() => void run(() => seedDefaultCategoriesAction(), { success: "Common categories added" })}
              >
                Add common categories
              </button>
              <button type="button" className="btn btn-primary" onClick={openAdd}>
                <IconPlus className="h-4 w-4" />
                Add Category
              </button>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((c) => {
            const tile = CATEGORY_TILE[c.color] ?? CATEGORY_TILE.blue;
            const key = c.id ?? `raw:${c.name}`;
            const isOpen = menuFor === key;
            return (
              <div
                key={key}
                className="card group relative flex flex-col justify-between p-5 transition hover:border-accent"
              >
                <div className="flex items-start justify-between gap-3">
                  <Link href={`/medicines?category=${encodeURIComponent(c.name)}`} className="flex min-w-0 flex-1 items-center gap-3.5">
                    <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${tile.bg} ${tile.fg}`}>
                      <IconTag className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-base font-semibold text-foreground group-hover:text-primary dark:group-hover:text-accent">
                        {c.name}
                      </div>
                      <div className="text-xs font-medium text-muted-foreground">
                        {c.count} {c.count === 1 ? "medicine" : "medicines"}
                      </div>
                    </div>
                  </Link>
                  {canEdit ? (
                    <div className="relative">
                      <button
                        type="button"
                        aria-label={`Actions for ${c.name}`}
                        onClick={() => setMenuFor(isOpen ? null : key)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground"
                      >
                        <IconMore className="h-4 w-4" />
                      </button>
                      {isOpen ? (
                        <>
                          <div className="fixed inset-0 z-10" onClick={() => setMenuFor(null)} />
                          <div className="absolute right-0 z-20 mt-1 w-36 overflow-hidden rounded-lg border border-border bg-card py-1 shadow-lg">
                            <button
                              type="button"
                              className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-foreground hover:bg-muted"
                              onClick={() => openEdit(c)}
                            >
                              <IconEdit className="h-3.5 w-3.5" />
                              Edit
                            </button>
                            {c.id ? (
                              <button
                                type="button"
                                className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-destructive hover:bg-destructive/10"
                                onClick={() => {
                                  setMenuFor(null);
                                  const ok = window.confirm(
                                    c.count > 0
                                      ? `Delete "${c.name}"? ${c.count} medicine(s) will become uncategorized.`
                                      : `Delete category "${c.name}"?`,
                                  );
                                  if (!ok) return;
                                  void run(() => deleteCategoryAction(c.id!), { success: "Category deleted" });
                                }}
                              >
                                <IconTrash className="h-3.5 w-3.5" />
                                Delete
                              </button>
                            ) : null}
                          </div>
                        </>
                      ) : null}
                    </div>
                  ) : null}
                </div>
                <Link
                  href={`/medicines?category=${encodeURIComponent(c.name)}`}
                  className="mt-4 line-clamp-2 text-sm text-muted-foreground"
                >
                  {c.description || "View medicines in this category."}
                </Link>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Category Modal */}
      {modal.open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]">
          <div className="fixed inset-0" onClick={() => setModal({ open: false })} />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={modal.item?.id ? "Edit Category" : "Add Category"}
            className="card relative z-10 w-full max-w-md overflow-hidden shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <h2 className="text-lg font-semibold text-foreground">
                {modal.item?.id ? "Edit Category" : "Add Category"}
              </h2>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setModal({ open: false })}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <IconX className="h-4 w-4" />
              </button>
            </div>
            <form
              className="space-y-4 p-6"
              onSubmit={(e) => {
                e.preventDefault();
                if (!name.trim()) return toast("Enter a category name", "error");
                void run(() => saveCategoryAction({ name: name.trim(), description: description.trim() || null, color }, modal.item?.id ?? null), {
                  success: modal.item?.id ? "Category updated" : "Category added",
                  onOk: () => setModal({ open: false }),
                });
              }}
            >
              <label className="block">
                <span className="label">Category name</span>
                <input
                  className="input"
                  required
                  maxLength={60}
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Antibiotics"
                />
              </label>
              <label className="block">
                <span className="label">Description</span>
                <textarea
                  className="input h-20 resize-none"
                  maxLength={200}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Short note about medicines in this category"
                />
              </label>
              <div>
                <span className="label">Icon color</span>
                <div className="flex flex-wrap gap-2">
                  {CATEGORY_COLORS.map((col) => {
                    const t = CATEGORY_TILE[col];
                    return (
                      <button
                        key={col}
                        type="button"
                        title={t.label}
                        onClick={() => setColor(col)}
                        className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${t.bg} ${t.fg} ${
                          color === col ? "ring-2 ring-accent ring-offset-2 ring-offset-card" : "opacity-75 hover:opacity-100"
                        }`}
                      >
                        <IconTag className="h-4 w-4" />
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" className="btn" onClick={() => setModal({ open: false })}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={pending}>
                  {pending ? "Saving…" : modal.item?.id ? "Save Category" : "Add Category"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
