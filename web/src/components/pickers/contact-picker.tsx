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

type Contact = { number: string; name: string };

// Multi-select contacts from across all the bot's WhatsApp groups. Used by
// the excluded-members editor "pick from contacts" dialog.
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
          <DialogTitle>Pick contacts to exclude</DialogTitle>
          <DialogDescription>
            Contacts come from every group this bot is in. Pick by name or number.
          </DialogDescription>
        </DialogHeader>

        <InputGroup>
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Search name or number…"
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
                  {data ? "No matches." : "Bot isn't connected yet."}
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
                      {isAlready && <span className="text-xs text-muted-foreground">already excluded</span>}
                    </label>
                  </li>
                );
              })}
              {filtered.length > 500 && (
                <li className="px-3 py-2 text-center text-xs text-muted-foreground">
                  Showing 500 of {filtered.length} — refine your search to narrow down.
                </li>
              )}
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
