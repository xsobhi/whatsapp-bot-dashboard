"use client";

import { useEffect, useState } from "react";
import { ListPlusIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { GroupPickerDialog } from "@/components/pickers/group-picker";
import { EditorShell, EditorSkeleton, saveEditor, useEditorData } from "./editor-shell";
import { useI18n } from "@/lib/i18n/provider";

type Payload = { value: string };

export function SingleEditor({ slug }: { slug: string }) {
  const { t } = useI18n();
  const { data, isLoading, mutate } = useEditorData<Payload>(slug);
  const [value, setValue] = useState("");
  const [saved, setSaved] = useState("");
  const [busy, setBusy] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    if (data) {
      setValue(data.value || "");
      setSaved(data.value || "");
    }
  }, [data]);

  const dirty = value !== saved;

  async function onSave() {
    setBusy(true);
    const ok = await saveEditor(slug, { value: value.trim() });
    if (ok) {
      setSaved(value.trim());
      mutate();
    }
    setBusy(false);
  }

  if (isLoading) return <EditorSkeleton />;

  return (
    <EditorShell onSave={onSave} busy={busy} dirty={dirty}>
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="single-input">{t("ed_value")}</FieldLabel>
          <div className="flex gap-2">
            <Input
              id="single-input"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={t("ed_value_placeholder")}
              className="flex-1"
            />
            {value && (
              <Button variant="ghost" size="icon" onClick={() => setValue("")} aria-label={t("ed_clear")}>
                <XIcon />
              </Button>
            )}
          </div>
          <FieldDescription>{t("ed_value_help")}</FieldDescription>
          <Button onClick={() => setPickerOpen(true)} variant="default" size="sm" className="self-start">
            <ListPlusIcon data-icon="inline-start" />
            {t("ed_pick_from_whatsapp")}
          </Button>
        </Field>
      </FieldGroup>

      <GroupPickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        multiple={false}
        onConfirm={(names) => names[0] && setValue(names[0])}
      />
    </EditorShell>
  );
}
