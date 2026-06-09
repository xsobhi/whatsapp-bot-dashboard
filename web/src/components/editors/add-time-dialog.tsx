"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/lib/i18n/provider";
import { parseTimeInput, type ScheduleTime } from "@/lib/cron";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onAdd: (tm: ScheduleTime) => void;
}

export function AddTimeDialog({ open, onOpenChange, onAdd }: Props) {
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
