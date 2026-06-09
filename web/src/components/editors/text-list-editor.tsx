"use client";

import { useEffect, useState } from "react";
import { ListPlusIcon, PlusIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { GroupPickerDialog } from "@/components/pickers/group-picker";
import { EditorShell, EditorSkeleton, saveEditor, useEditorData } from "./editor-shell";

type Payload = { items: string[] };

export function TextListEditor({ slug }: { slug: string }) {
  const { data, isLoading, mutate } = useEditorData<Payload>(slug);
  const [items, setItems] = useState<string[]>([]);
  const [savedItems, setSavedItems] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    if (data?.items) {
      setItems(data.items);
      setSavedItems(data.items);
    }
  }, [data]);

  const dirty = JSON.stringify(items) !== JSON.stringify(savedItems);

  function update(i: number, v: string) {
    setItems((prev) => prev.map((x, idx) => (idx === i ? v : x)));
  }
  function add() {
    setItems((prev) => [...prev, ""]);
  }
  function remove(i: number) {
    setItems((prev) => prev.filter((_, idx) => idx !== i));
  }
  function addFromPicker(names: string[]) {
    setItems((prev) => {
      const seen = new Set(prev.filter(Boolean));
      const next = [...prev];
      for (const n of names) {
        if (!seen.has(n)) {
          next.push(n);
          seen.add(n);
        }
      }
      return next;
    });
  }

  async function onSave() {
    setBusy(true);
    const cleaned = items.map((s) => s.trim()).filter(Boolean);
    const ok = await saveEditor(slug, { items: cleaned });
    if (ok) {
      setItems(cleaned);
      setSavedItems(cleaned);
      mutate();
    }
    setBusy(false);
  }

  if (isLoading) return <EditorSkeleton />;

  const Toolbar = (
    <div className="flex flex-wrap gap-2">
      <Button onClick={() => setPickerOpen(true)} variant="default" size="sm">
        <ListPlusIcon data-icon="inline-start" />
        Pick from WhatsApp
      </Button>
      <Button onClick={add} variant="outline" size="sm">
        <PlusIcon data-icon="inline-start" />
        Add manually
      </Button>
    </div>
  );

  return (
    <EditorShell onSave={onSave} busy={busy} dirty={dirty}>
      {items.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>No entries</EmptyTitle>
            <EmptyDescription>Pick from the bot's WhatsApp groups, or add a row manually.</EmptyDescription>
          </EmptyHeader>
          {Toolbar}
        </Empty>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-2">
            {items.map((value, i) => (
              <div key={i} className="flex gap-2">
                <Input
                  value={value}
                  onChange={(e) => update(i, e.target.value)}
                  placeholder="Group name as it appears in WhatsApp"
                />
                <Button onClick={() => remove(i)} variant="ghost" size="icon" aria-label="Remove">
                  <XIcon />
                </Button>
              </div>
            ))}
          </div>
          {Toolbar}
        </div>
      )}

      <GroupPickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        alreadySelected={items}
        onConfirm={addFromPicker}
      />
    </EditorShell>
  );
}
