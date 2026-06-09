"use client";

import { useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import { SearchIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { fetcher } from "@/lib/api";
import { useI18n } from "@/lib/i18n/provider";

type Contact = { number: string; name: string };

export function ContactPickerDialog({
  open,
  onOpenChange,
  alreadyExcluded = [],
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  alreadyExcluded?: string[];
  onConfirm: (contacts: Contact[]) => void;
}) {
  const { t } = useI18n();
  const { data, isLoading } = useSWR<{ contacts: Contact[] }>(open ? "/api/contacts" : null, fetcher);
  const [filter, setFilter] = useState("");
  const [chosen, setChosen] = useState<Map<string, Contact>>(new Map());

  useEffect(() => {
    if (open) setChosen(new Map());
  }, [open]);

  const filtered = useMemo(() => {
    const f = filter.toLowerCase().trim();
    return (data?.contacts || []).filter((c) =>
      !f || c.name.toLowerCase().includes(f) || c.number.includes(f),
    );
  }, [data, filter]);

  const toggle = (c: Contact) => {
    setChosen((prev) => {
      const next = new Map(prev);
      if (next.has(c.number)) next.delete(c.number);
      else next.set(c.number, c);
      return next;
    });
  };

  const confirm = () => {
    onConfirm(Array.from(chosen.values()));
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("pk_contacts_title")}</DialogTitle>
          <DialogDescription>{t("pk_contacts_desc")}</DialogDescription>
        </DialogHeader>

        <InputGroup>
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder={t("pk_contacts_search")}
            autoFocus
          />
        </InputGroup>

        {isLoading ? (
          <Skeleton className="h-64" />
        ) : (
          <ScrollArea className="h-72 rounded-md border">
            <ul className="divide-y">
              {filtered.length === 0 && (
                <li className="px-3 py-6 text-center text-sm text-muted-foreground">
                  {data ? t("pk_contacts_none") : t("pk_bot_not_connected")}
                </li>
              )}
              {filtered.slice(0, 500).map((c) => {
                const isAlready = alreadyExcluded.includes(c.number);
                const isChosen = chosen.has(c.number);
                return (
                  <li key={c.number}>
                    <label className={`flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-muted/50 ${isAlready ? "opacity-50" : ""}`}>
                      <Checkbox
                        checked={isChosen}
                        disabled={isAlready}
                        onCheckedChange={() => toggle(c)}
                      />
                      <div className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-sm font-medium">{c.name}</span>
                        <span className="font-mono text-xs text-muted-foreground">{c.number}</span>
                      </div>
                      {isAlready && <span className="text-xs text-muted-foreground">{t("pk_already_excluded")}</span>}
                    </label>
                  </li>
                );
              })}
              {filtered.length > 500 && (
                <li className="px-3 py-2 text-center text-xs text-muted-foreground">
                  {t("pk_showing_500")} {filtered.length} — {t("pk_refine_search")}
                </li>
              )}
            </ul>
          </ScrollArea>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>{t("cancel")}</Button>
          <Button onClick={confirm} disabled={chosen.size === 0}>
            {t("pk_add")} {chosen.size > 0 ? `(${chosen.size})` : ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
