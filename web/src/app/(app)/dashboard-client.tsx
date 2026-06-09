"use client";

import useSWR from "swr";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangleIcon,
  CalendarRangeIcon,
  HashIcon,
  KeyRoundIcon,
  PlusIcon,
  UsersIcon,
} from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/stat-card";
import { PageHeader } from "@/components/page-header";
import { CreateBotDialog } from "@/components/create-bot-dialog";
import { api, fetcher } from "@/lib/api";
import { useBots } from "@/lib/bots";
import { useBotChannel } from "@/lib/socket";
import { useI18n } from "@/lib/i18n/provider";

import { DashboardActionBar } from "./dashboard-action-bar";
import { ConnectionCard } from "./dashboard-connection-card";
import { LogsCard } from "./dashboard-logs-card";

type Stats = { schedules: number; groups: number; excluded: number; keywords: number };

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
        actions={<DashboardActionBar status={status} quarantined={quarantined} busy={busy} act={act} />}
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
