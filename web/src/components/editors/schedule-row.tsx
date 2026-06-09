"use client";

import { ChevronDownIcon, ClockIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useI18n } from "@/lib/i18n/provider";
import { cn } from "@/lib/utils";
import { allSimple, cronToTime, formatTime } from "@/lib/cron";
import { ScheduleForm } from "./schedule-form";
import type { Schedule } from "./schedule-types";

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

interface Props {
  schedule: Schedule;
  open: boolean;
  onToggle: () => void;
  onPatch: (patch: Partial<Schedule>) => void;
  onDelete: () => void;
}

export function ScheduleRow({ schedule, open, onToggle, onPatch, onDelete }: Props) {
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
