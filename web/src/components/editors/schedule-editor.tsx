"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ChevronDownIcon,
  ClockIcon,
  ListPlusIcon,
  PlusIcon,
  SearchIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { GroupPickerDialog } from "@/components/pickers/group-picker";
import { EditorShell, EditorSkeleton, saveEditor, useEditorData } from "./editor-shell";
import { useI18n } from "@/lib/i18n/provider";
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

export function ScheduleEditor({ slug }: { slug: string }) {
  const { t } = useI18n();
  const { data, isLoading, mutate } = useEditorData<Payload>(slug);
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

function summarizeMessage(msg: string): string {
  const oneLine = msg.replace(/\s+/g, " ").trim();
  if (!oneLine) return "—";
  return oneLine.length > 60 ? oneLine.slice(0, 60) + "…" : oneLine;
}

function summarizeTimes(crons: string[], neverLabel: string, advLabel: string): string {
  if (crons.length === 0) return neverLabel;
  if (allSimple(crons)) {
    return crons.map((c) => formatTime(cronToTime(c)!)).join(" · ");
  }
  return `${crons.length} cron · ${advLabel}`;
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
  const { t } = useI18n();
  return (
    <li>
      <div
        className={cn(
          "grid grid-cols-[auto_1fr_auto_auto] items-center gap-3 px-3 py-2.5 hover:bg-muted/30",
          !schedule.enabled && "opacity-60",
        )}
      >
        <Switch
          checked={schedule.enabled}
          onCheckedChange={(v) => onPatch({ enabled: v })}
          aria-label={t("sch_enable")}
        />
        <button onClick={onToggle} className="flex min-w-0 flex-col items-start text-start">
          <div className="flex w-full items-center gap-2 truncate text-sm font-medium">
            <span className="truncate">{schedule.group || <span className="text-muted-foreground">{t("sch_no_group")}</span>}</span>
          </div>
          <div className="flex w-full items-center gap-2 truncate text-xs text-muted-foreground">
            <span className="truncate">{summarizeMessage(schedule.message)}</span>
          </div>
        </button>
        <button
          onClick={onToggle}
          className="hidden items-center gap-1 whitespace-nowrap text-xs text-muted-foreground sm:flex"
        >
          <ClockIcon className="size-3" />
          {summarizeTimes(schedule.cron, t("sch_never"), t("sch_advanced"))}
        </button>
        <div className="flex items-center gap-1">
          <Button onClick={onToggle} variant="ghost" size="icon" className="size-8" aria-label={t("edit")}>
            <ChevronDownIcon className={cn("size-4 transition-transform", open && "rotate-180")} />
          </Button>
          <Button onClick={onDelete} variant="ghost" size="icon" className="size-8 text-muted-foreground hover:text-destructive" aria-label={t("delete")}>
            <Trash2Icon className="size-4" />
          </Button>
        </div>
      </div>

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
  const { t } = useI18n();
  const simpleByDefault = allSimple(schedule.cron);
  const [advanced, setAdvanced] = useState(!simpleByDefault);
  const [timeDialogOpen, setTimeDialogOpen] = useState(false);
  const [groupPickerOpen, setGroupPickerOpen] = useState(false);

  const times = useMemo(
    () => schedule.cron.map((c) => cronToTime(c)).filter(Boolean) as ScheduleTime[],
    [schedule.cron],
  );

  function addTime(tm: ScheduleTime) {
    onPatch({ cron: [...schedule.cron, timeToCron(tm)] });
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
          <FieldLabel htmlFor="sched-group">{t("sch_target_group")}</FieldLabel>
          <Input
            id="sched-group"
            value={schedule.group}
            onChange={(e) => onPatch({ group: e.target.value })}
            placeholder={t("sch_target_group_placeholder")}
          />
          <Button onClick={() => setGroupPickerOpen(true)} variant="default" size="sm" className="self-start">
            <ListPlusIcon data-icon="inline-start" />
            {t("ed_pick_from_whatsapp")}
          </Button>
        </Field>
        <Field>
          <FieldLabel htmlFor="sched-name">{t("sch_label")}</FieldLabel>
          <Input
            id="sched-name"
            value={schedule.name}
            onChange={(e) => onPatch({ name: e.target.value })}
            placeholder={t("sch_label_placeholder")}
          />
        </Field>
      </div>

      <Field>
        <FieldLabel htmlFor="sched-msg">{t("sch_message")}</FieldLabel>
        <Textarea
          id="sched-msg"
          value={schedule.message}
          onChange={(e) => onPatch({ message: e.target.value })}
          rows={3}
          placeholder={t("sch_message_placeholder")}
        />
      </Field>

      <Field>
        <div className="flex items-center justify-between">
          <FieldLabel>{advanced ? t("sch_cron_label") : t("sch_send_at")}</FieldLabel>
          <button
            type="button"
            onClick={() => setAdvanced((v) => !v)}
            className="text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            {advanced ? t("sch_use_time_picker") : t("sch_use_cron")}
          </button>
        </div>

        {!advanced ? (
          <div className="flex flex-col gap-3">
            {times.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {times.map((tm, i) => (
                  <span
                    key={i}
                    className="inline-flex items-center gap-1 rounded-full border bg-background px-2.5 py-1 text-xs font-medium"
                  >
                    <ClockIcon className="size-3 text-muted-foreground" />
                    {formatTime(tm)}
                    <button
                      type="button"
                      onClick={() => removeTime(i)}
                      className="ms-1 text-muted-foreground hover:text-destructive"
                      aria-label={t("sch_remove_time")}
                    >
                      <XIcon className="size-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <Button variant="outline" size="sm" onClick={() => setTimeDialogOpen(true)} className="self-start">
              <PlusIcon data-icon="inline-start" />
              {t("sch_add_time")}
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {schedule.cron.length === 0 && (
              <p className="text-xs text-muted-foreground">{t("sch_no_cron")}</p>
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
              {t("sch_add_expression")}
            </Button>
          </div>
        )}
      </Field>

      <AddTimeDialog open={timeDialogOpen} onOpenChange={setTimeDialogOpen} onAdd={addTime} />
      <GroupPickerDialog
        open={groupPickerOpen}
        onOpenChange={setGroupPickerOpen}
        multiple={false}
        onConfirm={(names) => names[0] && onPatch({ group: names[0] })}
      />
    </FieldGroup>
  );
}

function AddTimeDialog({
  open,
  onOpenChange,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onAdd: (tm: ScheduleTime) => void;
}) {
  const { t } = useI18n();
  const [draft, setDraft] = useState("09:00");

  function confirm() {
    const tm = parseTimeInput(draft);
    if (!tm) return;
    onAdd(tm);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("sch_add_time_title")}</DialogTitle>
          <DialogDescription>{t("sch_add_time_desc")}</DialogDescription>
        </DialogHeader>
        <FieldGroup>
          <Field>
            <FieldLabel>{t("sch_time")}</FieldLabel>
            <Input type="time" value={draft} onChange={(e) => setDraft(e.target.value)} autoFocus />
          </Field>
          <Field>
            <FieldLabel className="text-xs text-muted-foreground">{t("sch_quick_picks")}</FieldLabel>
            <div className="flex flex-wrap gap-2">
              {["09:00", "12:00", "15:00", "18:00", "21:00"].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setDraft(s)}
                  className="rounded-full border px-3 py-1 text-xs font-medium text-muted-foreground hover:border-primary/40 hover:text-foreground"
                >
                  {s}
                </button>
              ))}
            </div>
          </Field>
        </FieldGroup>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>{t("cancel")}</Button>
          <Button onClick={confirm}>{t("pk_add")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
