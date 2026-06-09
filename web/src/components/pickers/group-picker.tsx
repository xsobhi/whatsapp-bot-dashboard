"use client";

import { useEffect, useState } from "react";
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

type Group = { id: string; name: string };

export function GroupPickerDialog({
  open,
  onOpenChange,
  alreadySelected = [],
  onConfirm,
  multiple = true,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  alreadySelected?: string[];
  onConfirm: (names: string[]) => void;
  multiple?: boolean;
}) {
  const { t } = useI18n();
  const { data, isLoading } = useSWR<Group[]>(open ? "/api/whatsapp-groups" : null, fetcher);
  const [filter, setFilter] = useState("");
  const [chosen, setChosen] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (open) setChosen(new Set());
  }, [open]);

  const filtered = (data || []).filter((g) =>
    g.name.toLowerCase().includes(filter.toLowerCase().trim()),
  );

  const toggle = (name: string) => {
    setChosen((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else {
        if (!multiple) next.clear();
        next.add(name);
      }
      return next;
    });
  };

  const confirm = () => {
    onConfirm(Array.from(chosen));
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("pk_groups_title")}</DialogTitle>
          <DialogDescription>
            {multiple ? t("pk_groups_desc_multi") : t("pk_groups_desc_single")}
          </DialogDescription>
        </DialogHeader>

        <InputGroup>
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder={t("pk_groups_filter")}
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
                  {data ? t("pk_groups_none") : t("pk_bot_not_connected")}
                </li>
              )}
              {filtered.map((g) => {
                const isAlreadyIn = alreadySelected.includes(g.name);
                const isChosen = chosen.has(g.name);
                return (
                  <li key={g.id}>
                    <label className={`flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-muted/50 ${isAlreadyIn ? "opacity-50" : ""}`}>
                      <Checkbox
                        checked={isChosen}
                        disabled={isAlreadyIn}
                        onCheckedChange={() => toggle(g.name)}
                      />
                      <span className="flex-1 truncate text-sm">{g.name}</span>
                      {isAlreadyIn && <span className="text-xs text-muted-foreground">{t("pk_already_added")}</span>}
                    </label>
                  </li>
                );
              })}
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
