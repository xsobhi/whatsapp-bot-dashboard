"use client";

import Image from "next/image";
import useSWR from "swr";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangleIcon,
  ArrowDownIcon,
  CalendarRangeIcon,
  CheckCircle2Icon,
  CloudUploadIcon,
  HashIcon,
  KeyRoundIcon,
  LogOutIcon,
  MoreHorizontalIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  RotateCcwIcon,
  ShieldOffIcon,
  UsersIcon,
} from "lucide-react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { StatCard } from "@/components/stat-card";
import { StatusBadge } from "@/components/status-badge";
import { PageHeader } from "@/components/page-header";
import { CreateBotDialog } from "@/components/create-bot-dialog";
import { api, fetcher } from "@/lib/api";
import { useBots } from "@/lib/bots";
import { useBotChannel, type LogEvent } from "@/lib/socket";
import { useI18n } from "@/lib/i18n/provider";
import { cn } from "@/lib/utils";

type Stats = { schedules: number; groups: number; excluded: number; keywords: number };

const LOG_TONE: Record<string, string> = {
  success: "text-chart-1",
  error: "text-destructive",
  warn: "text-chart-3",
  info: "text-muted-foreground",
  system: "text-muted-foreground",
};

export function DashboardClient({
  initialStats,
}: {
  initialStats: Stats | null;
}) {
  const { t } = useI18n();
  const { activeBot, refresh, bots, loading } = useBots();
  const { status: live, logs } = useBotChannel(activeBot?.id);
  const { data: stats } = useSWR<Stats>(
    activeBot ? "/api/stats" : null,
    fetcher,
    {
      fallbackData: initialStats || undefined,
      refreshInterval: 30000,
    },
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [unpairOpen, setUnpairOpen] = useState(false);

  const status = live?.status || activeBot?.status || "disconnected";
  const qr = live?.qr || activeBot?.qr || null;
  const quarantined = status === "quarantined";

  useEffect(() => {
    if (live) refresh();
  }, [live, refresh]);

  async function act(name: string, path: string, msg: string) {
    if (!activeBot) return;
    setBusy(name);
    try {
      await api.post(path);
      toast.success(msg);
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusy(null);
    }
  }

  if (loading && bots.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-12 w-64" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28" />)}
        </div>
        <Skeleton className="h-64" />
      </div>
    );
  }

  if (bots.length === 0) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia className="rounded-lg bg-gradient-to-br from-chart-1/20 to-chart-2/20 text-primary">
            <PlusIcon className="size-6" />
          </EmptyMedia>
          <EmptyTitle>{t("no_bots_title")}</EmptyTitle>
          <EmptyDescription>{t("no_bots_desc")}</EmptyDescription>
        </EmptyHeader>
        <CreateBotDialog>
          <Button>{t("create_bot")}</Button>
        </CreateBotDialog>
      </Empty>
    );
  }

  if (!activeBot) {
    return (
      <Alert>
        <AlertTitle>{t("select_bot")}</AlertTitle>
        <AlertDescription>{t("dashboard_subtitle")}</AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={activeBot.name}
        description={t("dashboard_subtitle")}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={status} />
            {quarantined ? (
              <Button onClick={() => act("unq", "/api/unquarantine", t("status_ready"))} disabled={busy === "unq"}>
                {busy === "unq" ? <Spinner data-icon="inline-start" /> : <ShieldOffIcon data-icon="inline-start" />}
                {t("reset_quarantine")}
              </Button>
            ) : (
              <Button
                onClick={() => act("mig", "/api/trigger-migration", t("run_migration"))}
                disabled={busy === "mig" || status !== "ready"}
                size="sm"
              >
                {busy === "mig" ? <Spinner data-icon="inline-start" /> : <PlayIcon data-icon="inline-start" />}
                {t("run_migration")}
              </Button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" aria-label={t("actions")}>
                  <MoreHorizontalIcon data-icon="inline-start" />
                  {t("actions")}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-48">
                <DropdownMenuItem
                  onSelect={() => act("restart", "/api/restart", t("restart_bot"))}
                  disabled={busy === "restart"}
                >
                  <RotateCcwIcon />
                  {t("restart_bot")}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => act("backup", "/api/backup", t("backup_now"))}
                  disabled={busy === "backup" || status !== "ready"}
                >
                  <CloudUploadIcon />
                  {t("backup_now")}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() => setUnpairOpen(true)}
                  className="text-destructive focus:text-destructive"
                >
                  <LogOutIcon />
                  {t("unpair_wa")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <AlertDialog open={unpairOpen} onOpenChange={setUnpairOpen}>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>{t("unpair_wa_title")}</AlertDialogTitle>
                  <AlertDialogDescription>{t("unpair_wa_desc")}</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={() => {
                      setUnpairOpen(false);
                      act("unpair", "/api/logout-bot", t("unpair_wa_done"));
                    }}
                  >
                    {t("unpair_wa")}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        }
      />

      {quarantined && (
        <Alert variant="destructive">
          <AlertTriangleIcon />
          <AlertTitle>{t("quarantined_title")}</AlertTitle>
          <AlertDescription>{t("quarantined_desc")}</AlertDescription>
        </Alert>
      )}

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4 rise-in-stagger">
        <StatCard tone="mint" label={t("active_schedules")} value={stats?.schedules} icon={CalendarRangeIcon} />
        <StatCard tone="blue" label={t("configured_groups")} value={stats?.groups} icon={HashIcon} />
        <StatCard tone="amber" label={t("excluded_count")} value={stats?.excluded} icon={UsersIcon} />
        <StatCard tone="magenta" label={t("keywords_count")} value={stats?.keywords} icon={KeyRoundIcon} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <LogsCard logs={logs} />
        <ConnectionCard status={status} qr={qr} />
      </div>
    </div>
  );
}

function ConnectionCard({ status, qr }: { status: string; qr?: string | null }) {
  const { t } = useI18n();
  const linked = status === "ready" || status === "authenticated";

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
        <CardTitle className="text-sm font-medium">{t("scan_qr")}</CardTitle>
        <StatusBadge status={status} />
      </CardHeader>
      <CardContent>
        {linked ? (
          <div className="flex flex-col items-center gap-3 py-8 text-center">
            <div className="relative grid size-14 place-items-center rounded-full bg-gradient-to-br from-chart-1/30 to-chart-2/30 text-primary">
              <CheckCircle2Icon className="size-7" />
              <span className="absolute inset-0 rounded-full ring-1 ring-primary/40 animate-ping" />
            </div>
            <p className="text-base font-medium">{t("linked")}</p>
            <p className="max-w-[220px] text-sm text-muted-foreground">{t("linked_help")}</p>
          </div>
        ) : qr ? (
          <div className="flex flex-col items-center gap-3 py-2">
            {/* QR fades + scales subtly on refresh so a new code is visually obvious */}
            <div key={qr} className="rounded-lg border bg-white p-3 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:zoom-in-95">
              <Image src={qr} alt="WhatsApp QR" width={208} height={208} unoptimized className="size-52 rounded" />
            </div>
            <p className="text-center text-xs text-muted-foreground">{t("qr_help")}</p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 py-12 text-center">
            <div className="size-3 animate-pulse rounded-full bg-chart-3" />
            <p className="text-sm font-medium">{t("awaiting_handshake")}</p>
            <p className="text-xs text-muted-foreground">{t("no_qr_yet")}</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function LogsCard({ logs }: { logs: LogEvent[] }) {
  const { t } = useI18n();
  const [follow, setFollow] = useState(true);
  const shown = useMemo(() => (follow ? logs.slice(0, 200) : logs.slice(0, 200)), [logs, follow]);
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
