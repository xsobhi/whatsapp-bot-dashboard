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

type Group = { id: string; name: string };

// Multi-select WhatsApp groups by name. Used by the source-groups, refresh-
// groups, and (target-group, single-select) editors. Calls /api/whatsapp-groups
// which uses the active bot's live `getChats()`.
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
          <DialogTitle>Pick from WhatsApp groups</DialogTitle>
          <DialogDescription>
            {multiple ? "Select one or more groups. They'll be added to the list." : "Select one group."}
          </DialogDescription>
        </DialogHeader>

        <InputGroup>
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter groups…"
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
                  {data ? "No matching groups." : "Bot isn't connected yet."}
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
                      {isAlreadyIn && <span className="text-xs text-muted-foreground">already added</span>}
                    </label>
                  </li>
                );
              })}
            </ul>
          </ScrollArea>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={confirm} disabled={chosen.size === 0}>
            Add {chosen.size > 0 ? `(${chosen.size})` : ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
