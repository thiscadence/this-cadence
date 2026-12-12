import { Pencil, Plus, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "sonner";

import { Panel, SourceBadge } from "@/components/ui-bits";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { uid } from "@/lib/store";
import type { ManualItem } from "@/lib/types";

export interface Field {
  key: string;
  label: string;
  type?: "text" | "number" | "date" | "url" | "select";
  /** The choices of a "select" field. */
  options?: string[];
  required?: boolean;
}

function isWebUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

/** The add and edit form. Rendered only while open, so it always starts from the row being edited. */
function ItemDialog({ title, fields, item, onSave, onClose }: {
  title: string;
  fields: Field[];
  item: ManualItem | null;
  onSave: (item: ManualItem) => void;
  onClose: () => void;
}) {
  const formId = useId();
  const [draft, setDraft] = useState<Record<string, string>>(item ? { ...item } : {});
  const [errors, setErrors] = useState<Record<string, string>>({});

  const save = () => {
    const found: Record<string, string> = {};
    for (const f of fields) {
      const value = (draft[f.key] ?? "").trim();
      if (f.required && value === "") found[f.key] = `${f.label} is needed.`;
      else if (f.type === "url" && value !== "" && !isWebUrl(value)) found[f.key] = "Enter a full web address starting with https://";
      else if (f.type === "number" && value !== "" && !Number.isFinite(Number(value))) found[f.key] = `${f.label} must be a number.`;
    }
    setErrors(found);
    if (Object.keys(found).length) return;
    // Values that aren't part of this form are kept as they were.
    const next: ManualItem = { ...item, id: item?.id ?? uid() };
    for (const f of fields) next[f.key] = (draft[f.key] ?? "").trim();
    onSave(next);
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{item ? `Edit: ${title}` : `Add to ${title}`}</DialogTitle>
          <DialogDescription>Saved in this browser as entered by you.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          {fields.map((f, i) => {
            const id = `${formId}-${f.key}`;
            const error = errors[f.key];
            const common = {
              id,
              value: draft[f.key] ?? "",
              "aria-invalid": error ? (true as const) : undefined,
              "aria-describedby": error ? `${id}-error` : undefined,
            };
            return (
              <div key={f.key} className="space-y-1.5">
                <Label htmlFor={id}>{f.label}{f.required ? "" : " (optional)"}</Label>
                {f.type === "select" ? (
                  <select
                    {...common}
                    className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
                    onChange={(e) => setDraft((d) => ({ ...d, [f.key]: e.target.value }))}
                  >
                    <option value="">Not set</option>
                    {/* A value saved earlier stays selectable even when it is no longer one of the choices. */}
                    {[...new Set([...(f.options ?? []), ...(item?.[f.key] ? [item[f.key] ?? ""] : [])])].map((o) => (
                      <option key={o} value={o}>{o}</option>
                    ))}
                  </select>
                ) : (
                  <Input
                    {...common}
                    autoFocus={i === 0}
                    type={f.type ?? "text"}
                    maxLength={500}
                    {...(f.type === "number" ? { min: 0, inputMode: "numeric" as const } : {})}
                    onChange={(e) => setDraft((d) => ({ ...d, [f.key]: e.target.value }))}
                  />
                )}
                {error ? <p id={`${id}-error`} role="alert" className="text-sm text-destructive">{error}</p> : null}
              </div>
            );
          })}
          <DialogFooter className="gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit">Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** A list the student keeps by hand: add, edit and remove rows. */
export function ManualList({ title, description, fields, items, onChange, empty, badge = true }: {
  title: string;
  description?: string;
  fields: Field[];
  items: ManualItem[];
  onChange: (items: ManualItem[]) => void;
  empty: string;
  badge?: boolean;
}) {
  // "new", the row being edited, or nothing open.
  const [editing, setEditing] = useState<ManualItem | "new" | null>(null);

  const save = (item: ManualItem) => {
    onChange(items.some((x) => x.id === item.id) ? items.map((x) => (x.id === item.id ? item : x)) : [...items, item]);
  };
  const removeItem = (item: ManualItem) => {
    const before = items;
    onChange(items.filter((x) => x.id !== item.id));
    toast(`Removed from ${title}.`, { action: { label: "Undo", onClick: () => onChange(before) } });
  };

  return (
    <Panel
      title={title}
      action={
        <div className="flex items-center gap-2">
          {badge ? <SourceBadge kind="manual" /> : null}
          <Button size="sm" variant="outline" onClick={() => setEditing("new")} aria-label={`Add to ${title}`}>
            <Plus /> Add
          </Button>
        </div>
      }
    >
      {description ? <p className="-mt-1 mb-3 text-sm text-muted-foreground">{description}</p> : null}
      {items.length === 0 ? <p className="py-3 text-sm text-muted-foreground">{empty}</p> : null}
      <ul className="divide-y">
        {items.map((item) => {
          const name = item[fields[0]?.key ?? ""] ?? "";
          return (
            <li key={item.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-2.5">
              <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5">
                {fields.map((f, i) => {
                  const value = item[f.key] ?? "";
                  if (value === "") return null;
                  if (f.type === "url") {
                    return (
                      <a key={f.key} href={value} target="_blank" rel="noreferrer" className="truncate text-sm text-info underline-offset-2 hover:underline">
                        {value}
                      </a>
                    );
                  }
                  return (
                    <span key={f.key} className={i === 0 ? "min-w-0 break-words font-medium" : "text-sm text-muted-foreground"}>
                      {i === 0 ? value : `${f.label}: ${value}`}
                    </span>
                  );
                })}
              </div>
              <div className="flex shrink-0 gap-1">
                <Button size="icon" variant="ghost" className="size-8" aria-label={`Edit ${name}`} onClick={() => setEditing(item)}><Pencil /></Button>
                <Button size="icon" variant="ghost" className="size-8" aria-label={`Remove ${name}`} onClick={() => removeItem(item)}><Trash2 /></Button>
              </div>
            </li>
          );
        })}
      </ul>
      {editing ? (
        <ItemDialog title={title} fields={fields} item={editing === "new" ? null : editing} onSave={save} onClose={() => setEditing(null)} />
      ) : null}
    </Panel>
  );
}
