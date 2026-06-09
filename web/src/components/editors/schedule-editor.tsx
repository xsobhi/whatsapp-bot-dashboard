"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ChevronDownIcon,
  ClockIcon,
  PlusIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { EditorShell, EditorSkeleton, saveEditor, useEditorData } from "./editor-shell";
import { cn } from "@/lib/utils";
import {
  allSimple,
  cronToTime,
  formatTime,
  parseTimeInput,
  timeToCron,
  type ScheduleTime,
} from "@/lib/cron";

type Schedule = {
  _id?: string;
  name: string;
  group: string;
  message: string;
  cron: string[];
  enabled: boolean;
};
type Payload = { items: Schedule[] };

const EMPTY: Schedule = { name: "", group: "", message: "", cron: [], enabled: true };

const PRESETS: { label: string; time: ScheduleTime }[] = [
  { label: "09:00", time: { hour: 9, minute: 0 } },
  { label: "12:00", time: { hour: 12, minute: 0 } },
  { label: "18:00", time: { hour: 18, minute: 0 } },
];

export function ScheduleEditor({ slug }: { slug: string }) {
  const { data, isLoading, mutate } = useEditorData<Payload>(slug);
  const [items, setItems] = useState<Schedule[]>([]);
  const [saved, setSaved] = useState<Schedule[]>([]);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (data?.items) {
      setItems(data.items);
      setSaved(data.items);
    }
  }, [data]);

  const dirty = useMemo(() => JSON.stringify(items) !== JSON.stringify(saved), [items, saved]);

  function update(i: number, patch: Partial<Schedule>) {
    setItems((prev) => prev.map((s, idx) => (idx === i ? { ...s, ...patch } : s)));
  }
  function addSchedule() {
    setItems((prev) => [...prev, { ...EMPTY }]);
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
        {items.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>No schedules</EmptyTitle>
              <EmptyDescription>Add a row for each group you want to broadcast to.</EmptyDescription>
            </EmptyHeader>
            <Button onClick={addSchedule} size="sm">
              <PlusIcon data-icon="inline-start" />
              Add schedule
            </Button>
          </Empty>
        ) : (
          <>
            <ul className="divide-y rounded-md border bg-card">
              {items.map((s, i) => (
                <ScheduleRow
                  key={i}
                  schedule={s}
                  open={expanded === i}
                  onToggle={() => setExpanded(expanded === i ? null : i)}
                  onPatch={(patch) => update(i, patch)}
                  onDelete={() => removeSchedule(i)}
                />
              ))}
            </ul>
            <Button onClick={addSchedule} variant="outline" size="sm" className="self-start">
              <PlusIcon data-icon="inline-start" />
              Add schedule
            </Button>
          </>
        )}
      </div>
    </EditorShell>
  );
}

function summarizeMessage(msg: string): string {
  const oneLine = msg.replace(/\s+/g, " ").trim();
  if (!oneLine) return "—";
  return oneLine.length > 60 ? oneLine.slice(0, 60) + "…" : oneLine;
}

function summarizeTimes(crons: string[]): string {
  if (crons.length === 0) return "Never";
  if (allSimple(crons)) {
    return crons
      .map((c) => formatTime(cronToTime(c)!))
      .join(" · ");
  }
  return `${crons.length} cron · advanced`;
}

function ScheduleRow({
  schedule,
  open,
  onToggle,
  onPatch,
  onDelete,
}: {
  schedule: Schedule;
  open: boolean;
  onToggle: () => void;
  onPatch: (patch: Partial<Schedule>) => void;
  onDelete: () => void;
}) {
  return (
    <li>
      {/* Compact header row — always visible. */}
      <div
        className={cn(
          "grid grid-cols-[auto_1fr_auto_auto] items-center gap-3 px-3 py-2.5 hover:bg-muted/30",
          !schedule.enabled && "opacity-60",
        )}
      >
        <Switch
          checked={schedule.enabled}
          onCheckedChange={(v) => onPatch({ enabled: v })}
          aria-label="Enable schedule"
        />
        <button onClick={onToggle} className="flex min-w-0 flex-col items-start text-start">
          <div className="flex w-full items-center gap-2 truncate text-sm font-medium">
            <span className="truncate">{schedule.group || <span className="text-muted-foreground">No group</span>}</span>
          </div>
          <div className="flex w-full items-center gap-2 truncate text-xs text-muted-foreground">
            <span className="truncate">{summarizeMessage(schedule.message)}</span>
          </div>
        </button>
        <button
          onClick={onToggle}
          className="hidden items-center gap-1 whitespace-nowrap text-xs text-muted-foreground sm:flex"
          aria-label="Times"
        >
          <ClockIcon className="size-3" />
          {summarizeTimes(schedule.cron)}
        </button>
        <div className="flex items-center gap-1">
          <Button onClick={onToggle} variant="ghost" size="icon" className="size-8" aria-label="Edit">
            <ChevronDownIcon className={cn("size-4 transition-transform", open && "rotate-180")} />
          </Button>
          <Button onClick={onDelete} variant="ghost" size="icon" className="size-8 text-muted-foreground hover:text-destructive" aria-label="Delete">
            <Trash2Icon className="size-4" />
          </Button>
        </div>
      </div>

      {/* Inline edit — visible when expanded. */}
      {open && (
        <div className="border-t bg-muted/20 p-4">
          <ScheduleForm schedule={schedule} onPatch={onPatch} />
        </div>
      )}
    </li>
  );
}

function ScheduleForm({
  schedule,
  onPatch,
}: {
  schedule: Schedule;
  onPatch: (patch: Partial<Schedule>) => void;
}) {
  const simpleByDefault = allSimple(schedule.cron);
  const [advanced, setAdvanced] = useState(!simpleByDefault);

  const times = useMemo(
    () => schedule.cron.map((c) => cronToTime(c)).filter(Boolean) as ScheduleTime[],
    [schedule.cron],
  );

  function addTime(t: ScheduleTime) {
    const next = [...schedule.cron, timeToCron(t)];
    onPatch({ cron: next });
  }
  function removeTime(idx: number) {
    onPatch({ cron: schedule.cron.filter((_, i) => i !== idx) });
  }
  function setCronAt(idx: number, value: string) {
    onPatch({ cron: schedule.cron.map((c, i) => (i === idx ? value : c)) });
  }
  function addCron() {
    onPatch({ cron: [...schedule.cron, ""] });
  }
  function removeCronAt(idx: number) {
    onPatch({ cron: schedule.cron.filter((_, i) => i !== idx) });
  }

  return (
    <FieldGroup>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field>
          <FieldLabel htmlFor="sched-group">Target group</FieldLabel>
          <Input
            id="sched-group"
            value={schedule.group}
            onChange={(e) => onPatch({ group: e.target.value })}
            placeholder='Exact group name (or "*" for every group)'
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="sched-name">Label (optional)</FieldLabel>
          <Input
            id="sched-name"
            value={schedule.name}
            onChange={(e) => onPatch({ name: e.target.value })}
            placeholder="e.g. Morning promo"
          />
        </Field>
      </div>

      <Field>
        <FieldLabel htmlFor="sched-msg">Message</FieldLabel>
        <Textarea
          id="sched-msg"
          value={schedule.message}
          onChange={(e) => onPatch({ message: e.target.value })}
          rows={3}
          placeholder="Type the message that will be sent…"
        />
      </Field>

      <Field>
        <div className="flex items-center justify-between">
          <FieldLabel>{advanced ? "Cron expressions" : "Send at"}</FieldLabel>
          <button
            type="button"
            onClick={() => setAdvanced((v) => !v)}
            className="text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            {advanced ? "Use time picker" : "Use cron (advanced)"}
          </button>
        </div>

        {!advanced ? (
          <SimpleTimes
            times={times}
            onAdd={addTime}
            onRemove={removeTime}
          />
        ) : (
          <div className="flex flex-col gap-2">
            {schedule.cron.length === 0 && (
              <p className="text-xs text-muted-foreground">No cron expressions yet.</p>
            )}
            {schedule.cron.map((c, i) => (
              <div key={i} className="flex items-center gap-2">
                <Input
                  value={c}
                  onChange={(e) => setCronAt(i, e.target.value)}
                  placeholder="0 9 * * *"
                  className="font-mono"
                />
                <Button variant="ghost" size="icon" onClick={() => removeCronAt(i)}>
                  <XIcon />
                </Button>
              </div>
            ))}
            <Button variant="outline" size="sm" onClick={addCron} className="self-start">
              <PlusIcon data-icon="inline-start" />
              Add expression
            </Button>
          </div>
        )}
      </Field>
    </FieldGroup>
  );
}

function SimpleTimes({
  times,
  onAdd,
  onRemove,
}: {
  times: ScheduleTime[];
  onAdd: (t: ScheduleTime) => void;
  onRemove: (idx: number) => void;
}) {
  const [draft, setDraft] = useState("09:00");
  function addDraft() {
    const t = parseTimeInput(draft);
    if (!t) return;
    onAdd(t);
  }
  return (
    <div className="flex flex-col gap-3">
      {times.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {times.map((t, i) => (
            <span
              key={i}
              className="inline-flex items-center gap-1 rounded-full border bg-background px-2.5 py-1 text-xs font-medium"
            >
              <ClockIcon className="size-3 text-muted-foreground" />
              {formatTime(t)}
              <button
                type="button"
                onClick={() => onRemove(i)}
                className="ms-1 text-muted-foreground hover:text-destructive"
                aria-label="Remove time"
              >
                <XIcon className="size-3" />
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Input
          type="time"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          className="w-32"
        />
        <Button onClick={addDraft} variant="outline" size="sm">
          <PlusIcon data-icon="inline-start" />
          Add
        </Button>
        <span className="text-xs text-muted-foreground">·</span>
        {PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => onAdd(p.time)}
            className="rounded-full border px-2.5 py-1 text-xs font-medium text-muted-foreground hover:border-primary/40 hover:text-foreground"
          >
            {p.label}
          </button>
        ))}
      </div>
    </div>
  );
}
