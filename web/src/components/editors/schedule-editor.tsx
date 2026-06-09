"use client";

import { useEffect, useMemo, useState } from "react";
import { PlusIcon, SearchIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { EditorShell, EditorSkeleton, saveEditor, useEditorData } from "./editor-shell";
import { useI18n } from "@/lib/i18n/provider";
import { ScheduleRow } from "./schedule-row";
import { EMPTY_SCHEDULE, type Schedule, type SchedulePayload } from "./schedule-types";

export function ScheduleEditor({ slug }: { slug: string }) {
  const { t } = useI18n();
  const { data, isLoading, mutate } = useEditorData<SchedulePayload>(slug);
  const [items, setItems] = useState<Schedule[]>([]);
  const [saved, setSaved] = useState<Schedule[]>([]);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (data?.items) {
      setItems(data.items);
      setSaved(data.items);
    }
  }, [data]);

  const dirty = useMemo(() => JSON.stringify(items) !== JSON.stringify(saved), [items, saved]);
  const filteredIdx = useMemo(() => {
    const f = search.toLowerCase().trim();
    if (!f) return items.map((_, i) => i);
    return items
      .map((s, i) => ({ s, i }))
      .filter(({ s }) =>
        s.group.toLowerCase().includes(f) ||
        s.message.toLowerCase().includes(f) ||
        s.name.toLowerCase().includes(f),
      )
      .map(({ i }) => i);
  }, [items, search]);

  function update(i: number, patch: Partial<Schedule>) {
    setItems((prev) => prev.map((s, idx) => (idx === i ? { ...s, ...patch } : s)));
  }
  function addSchedule() {
    setItems((prev) => [...prev, { ...EMPTY_SCHEDULE }]);
    setExpanded(items.length);
  }
  function removeSchedule(i: number) {
    setItems((prev) => prev.filter((_, idx) => idx !== i));
    if (expanded === i) setExpanded(null);
  }

  async function onSave() {
    setBusy(true);
    const cleaned = items
      .map((s) => ({ ...s, cron: s.cron.map((c) => c.trim()).filter(Boolean) }))
      .filter((s) => s.group.trim() || s.message.trim() || s.cron.length > 0);
    const ok = await saveEditor(slug, { items: cleaned });
    if (ok) {
      setItems(cleaned);
      setSaved(cleaned);
      mutate();
    }
    setBusy(false);
  }

  if (isLoading) return <EditorSkeleton />;

  return (
    <EditorShell onSave={onSave} busy={busy} dirty={dirty}>
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <InputGroup className="max-w-md flex-1">
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
            <InputGroupInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("sch_search_placeholder")}
              disabled={items.length === 0}
            />
          </InputGroup>
          <Button onClick={addSchedule} size="sm">
            <PlusIcon data-icon="inline-start" />
            {t("sch_add")}
          </Button>
        </div>

        {items.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>{t("sch_none")}</EmptyTitle>
              <EmptyDescription>{t("sch_none_desc")}</EmptyDescription>
            </EmptyHeader>
            <Button onClick={addSchedule} size="sm">
              <PlusIcon data-icon="inline-start" />
              {t("sch_add")}
            </Button>
          </Empty>
        ) : filteredIdx.length === 0 ? (
          <p className="rounded-md border bg-card py-12 text-center text-sm text-muted-foreground">
            {t("sch_no_match")} “{search}”.
          </p>
        ) : (
          <ul className="divide-y rounded-md border bg-card">
            {filteredIdx.map((i) => (
              <ScheduleRow
                key={i}
                schedule={items[i]}
                open={expanded === i}
                onToggle={() => setExpanded(expanded === i ? null : i)}
                onPatch={(patch) => update(i, patch)}
                onDelete={() => removeSchedule(i)}
              />
            ))}
          </ul>
        )}
      </div>
    </EditorShell>
  );
}
