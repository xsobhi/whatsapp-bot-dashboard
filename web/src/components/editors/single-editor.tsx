"use client";

import { useEffect, useState } from "react";
import { ListPlusIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { GroupPickerDialog } from "@/components/pickers/group-picker";
import { EditorShell, EditorSkeleton, saveEditor, useEditorData } from "./editor-shell";

type Payload = { value: string };

export function SingleEditor({ slug }: { slug: string }) {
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
          <FieldLabel htmlFor="single-input">Value</FieldLabel>
          <div className="flex gap-2">
            <Input
              id="single-input"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="Exact name as it appears in WhatsApp"
              className="flex-1"
            />
            {value && (
              <Button variant="ghost" size="icon" onClick={() => setValue("")} aria-label="Clear">
                <XIcon />
              </Button>
            )}
          </div>
          <FieldDescription>Only one value is stored. New input replaces the previous one.</FieldDescription>
          <Button onClick={() => setPickerOpen(true)} variant="outline" size="sm" className="self-start">
            <ListPlusIcon data-icon="inline-start" />
            Pick from WhatsApp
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
