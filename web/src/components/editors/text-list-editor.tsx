"use client";

import { useEffect, useState } from "react";
import { ListPlusIcon, PlusIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { GroupPickerDialog } from "@/components/pickers/group-picker";
import { EditorShell, EditorSkeleton, saveEditor, useEditorData } from "./editor-shell";
import { useI18n } from "@/lib/i18n/provider";

type Payload = { items: string[] };

export function TextListEditor({ slug }: { slug: string }) {
  const { t } = useI18n();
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
        {t("ed_pick_from_whatsapp")}
      </Button>
      <Button onClick={add} variant="outline" size="sm">
        <PlusIcon data-icon="inline-start" />
        {t("ed_add_manually")}
      </Button>
    </div>
  );

  return (
    <EditorShell onSave={onSave} busy={busy} dirty={dirty}>
      {items.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>{t("ed_no_entries")}</EmptyTitle>
            <EmptyDescription>{t("ed_no_entries_desc")}</EmptyDescription>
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
                  placeholder={t("ed_group_placeholder")}
                />
                <Button onClick={() => remove(i)} variant="ghost" size="icon" aria-label={t("remove")}>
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
