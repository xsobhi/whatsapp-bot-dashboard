"use client";

import { useMemo, useRef, useState } from "react";
import { ArrowDownIcon, PauseIcon } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useI18n } from "@/lib/i18n/provider";
import { type LogEvent } from "@/lib/socket";
import { cn } from "@/lib/utils";

const LOG_TONE: Record<string, string> = {
  success: "text-chart-1",
  error: "text-destructive",
  warn: "text-chart-3",
  info: "text-muted-foreground",
  system: "text-muted-foreground",
};

export function LogsCard({ logs }: { logs: LogEvent[] }) {
  const { t } = useI18n();
  const [follow, setFollow] = useState(true);
  const shown = useMemo(() => logs.slice(0, 200), [logs]);
  // Snapshot the displayed list when "follow" turns off so the user can read
  // without it shifting under them.
  const frozenRef = useRef<LogEvent[] | null>(null);
  if (follow) frozenRef.current = null;
  else if (!frozenRef.current) frozenRef.current = shown;
  const list = follow ? shown : (frozenRef.current || shown);

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
        <div>
          <CardTitle className="text-sm font-medium">{t("system_logs")}</CardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">{t("logs_subtitle")}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setFollow((v) => !v)}
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium",
              follow ? "border-primary/40 bg-primary/10 text-primary" : "border-border text-muted-foreground",
            )}
            title={follow ? "Pause live tail" : "Resume live tail"}
          >
            {follow ? <ArrowDownIcon className="size-3" /> : <PauseIcon className="size-3" />}
            {follow ? "Live" : "Paused"}
          </button>
          <span className="font-mono text-xs text-muted-foreground">{list.length}/200</span>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {list.length === 0 ? (
          <p className="px-6 py-12 text-center text-sm text-muted-foreground">{t("no_logs")}</p>
        ) : (
          <ScrollArea className="h-[420px]">
            <ul className="divide-y divide-border/40">
              {list.map((log, i) => (
                <li
                  key={`${log.time}-${i}`}
                  className="grid grid-cols-[72px_56px_1fr] gap-3 px-4 py-1.5 font-mono text-[11px] leading-relaxed hover:bg-muted/40"
                >
                  <span className="text-muted-foreground/70">{log.time}</span>
                  <span className={cn("uppercase tracking-wide", LOG_TONE[log.type] || "text-muted-foreground")}>
                    {log.type}
                  </span>
                  <span className="break-words text-foreground/90">{log.message}</span>
                </li>
              ))}
            </ul>
          </ScrollArea>
        )}
      </CardContent>
    </Card>
  );
}
