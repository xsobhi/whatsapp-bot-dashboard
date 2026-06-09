"use client";

import { useMemo, useState } from "react";
import { ClockIcon, ListPlusIcon, PlusIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { GroupPickerDialog } from "@/components/pickers/group-picker";
import { useI18n } from "@/lib/i18n/provider";
import {
  allSimple,
  cronToTime,
  formatTime,
  timeToCron,
  type ScheduleTime,
} from "@/lib/cron";
import type { Schedule } from "./schedule-types";
import { AddTimeDialog } from "./add-time-dialog";

interface Props {
  schedule: Schedule;
  onPatch: (patch: Partial<Schedule>) => void;
}

export function ScheduleForm({ schedule, onPatch }: Props) {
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

