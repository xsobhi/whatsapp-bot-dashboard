"use client";

import { useEffect, useMemo, useState } from "react";
import { ListPlusIcon, PlusIcon, SearchIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { ContactPickerDialog } from "@/components/pickers/contact-picker";
import { EditorShell, EditorSkeleton, saveEditor, useEditorData } from "./editor-shell";
import { useI18n } from "@/lib/i18n/provider";

type Item = { _id?: string; number: string; name: string; date?: string };
type Payload = { items: Item[] };

export function ExcludedEditor({ slug }: { slug: string }) {
  const { t } = useI18n();
  const { data, isLoading, mutate } = useEditorData<Payload>(slug);
  const [items, setItems] = useState<Item[]>([]);
  const [saved, setSaved] = useState<Item[]>([]);
  const [number, setNumber] = useState("");
  const [name, setName] = useState("");
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    if (data?.items) {
      setItems(data.items);
      setSaved(data.items);
    }
  }, [data]);

  const dirty = JSON.stringify(items.map(serialize)) !== JSON.stringify(saved.map(serialize));

  function add() {
    const num = number.replace(/[^0-9]/g, "");
    if (!num) return;
    if (items.some((i) => i.number === num)) return;
    setItems((prev) => [{ number: num, name: name.trim() || "Imported", date: new Date().toISOString() }, ...prev]);
    setNumber("");
    setName("");
  }

  function addFromPicker(contacts: { number: string; name: string }[]) {
    setItems((prev) => {
      const seen = new Set(prev.map((i) => i.number));
      const next = [...prev];
      const now = new Date().toISOString();
      for (const c of contacts) {
        if (!seen.has(c.number)) {
          next.unshift({ number: c.number, name: c.name, date: now });
          seen.add(c.number);
        }
      }
      return next;
    });
  }

  function remove(num: string) {
    setItems((prev) => prev.filter((i) => i.number !== num));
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

  const filtered = useMemo(() => {
    const f = filter.toLowerCase().trim();
    if (!f) return items;
    return items.filter((i) => i.number.includes(f) || (i.name || "").toLowerCase().includes(f));
  }, [items, filter]);

  if (isLoading) return <EditorSkeleton />;

  return (
    <EditorShell onSave={onSave} busy={busy} dirty={dirty}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">{t("ex_subtitle")}</p>
          <Button onClick={() => setPickerOpen(true)} size="sm">
            <ListPlusIcon data-icon="inline-start" />
            {t("pk_pick_from_contacts")}
          </Button>
        </div>

        <div className="grid gap-2 md:grid-cols-[1fr_1fr_auto]">
          <Input value={number} onChange={(e) => setNumber(e.target.value)} placeholder={t("ex_phone_placeholder")} />
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("ex_name_placeholder")} />
          <Button onClick={add} variant="outline">
            <PlusIcon data-icon="inline-start" />
            {t("ed_add_manually")}
          </Button>
        </div>

        {items.length > 0 && (
          <InputGroup>
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
            <InputGroupInput value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={t("ex_search_placeholder")} />
          </InputGroup>
        )}

        {filtered.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>{t("ex_nothing")}</EmptyTitle>
              <EmptyDescription>{t("ex_nothing_desc")}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("number")}</TableHead>
                <TableHead>{t("name")}</TableHead>
                <TableHead className="w-16" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((it) => (
                <TableRow key={it.number}>
                  <TableCell className="font-mono tabular-nums">{it.number}</TableCell>
                  <TableCell>{it.name}</TableCell>
                  <TableCell className="text-end">
                    <Button onClick={() => remove(it.number)} variant="ghost" size="icon" aria-label={t("remove")}>
                      <XIcon />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      <ContactPickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        alreadyExcluded={items.map((i) => i.number)}
        onConfirm={addFromPicker}
      />
    </EditorShell>
  );
}

function serialize(i: Item) {
  return { number: i.number, name: i.name };
}
