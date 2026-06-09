"use client";

import { useEffect, useState } from "react";
import { PlusIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { EditorShell, EditorSkeleton, saveEditor, useEditorData } from "./editor-shell";

type Item = { _id?: string; keyword: string };
type Payload = { items: Item[] };

export function KeywordsEditor({ slug }: { slug: string }) {
  const { data, isLoading, mutate } = useEditorData<Payload>(slug);
  const [items, setItems] = useState<Item[]>([]);
  const [saved, setSaved] = useState<Item[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (data?.items) {
      setItems(data.items);
      setSaved(data.items);
    }
  }, [data]);

  const dirty = JSON.stringify(items.map((i) => i.keyword)) !== JSON.stringify(saved.map((i) => i.keyword));

  function add() {
    const k = draft.toLowerCase().trim();
    if (!k) return;
    if (items.some((i) => i.keyword === k)) return;
    setItems((prev) => [...prev, { keyword: k }]);
    setDraft("");
  }

  function remove(k: string) {
    setItems((prev) => prev.filter((i) => i.keyword !== k));
  }

  async function onSave() {
    setBusy(true);
    const ok = await saveEditor(slug, { items });
    if (ok) {
      setSaved(items);
      mutate();
    }
    setBusy(false);
  }

  if (isLoading) return <EditorSkeleton />;

  return (
    <EditorShell onSave={onSave} busy={busy} dirty={dirty}>
      <div className="flex flex-col gap-4">
        <div className="flex gap-2">
          <Input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add();
              }
            }}
            placeholder="e.g. test, bot, fake"
          />
          <Button onClick={add} variant="outline">
            <PlusIcon data-icon="inline-start" />
            Add
          </Button>
        </div>

        {items.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>No keywords yet</EmptyTitle>
              <EmptyDescription>Anyone whose name contains a keyword is skipped during migration.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="flex flex-wrap gap-2">
            {items.map((it) => (
              <Badge key={it.keyword} variant="secondary" className="gap-1 py-1 ps-2 pe-1">
                {it.keyword}
                <Button onClick={() => remove(it.keyword)} variant="ghost" size="icon" className="size-5">
                  <XIcon className="size-3" />
                </Button>
              </Badge>
            ))}
          </div>
        )}
      </div>
    </EditorShell>
  );
}
