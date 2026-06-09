"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowUpRightIcon, CheckIcon, MoreHorizontalIcon, PlusIcon, Trash2Icon } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { CreateBotDialog } from "@/components/create-bot-dialog";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { api } from "@/lib/api";
import { useBots } from "@/lib/bots";
import { useI18n } from "@/lib/i18n/provider";
import { cn } from "@/lib/utils";

export default function BotsPage() {
  const { t } = useI18n();
  const router = useRouter();
  const { bots, activeBot, setActiveBot, refresh, loading } = useBots();
  const [busy, setBusy] = useState<string | null>(null);

  const switchAndGo = async (id: string) => {
    await setActiveBot(id);
    router.push("/");
  };

  async function del(id: string, name: string) {
    setBusy(id);
    try {
      await api.del(`/api/bots/${encodeURIComponent(id)}`);
      toast.success(`${t("delete")} — “${name}”`);
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("bots")}
        description={t("bots_subtitle")}
        actions={
          <CreateBotDialog>
            <Button>
              <PlusIcon data-icon="inline-start" />
              {t("new_bot")}
            </Button>
          </CreateBotDialog>
        }
      />

      {loading && bots.length === 0 ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-44" />)}
        </div>
      ) : bots.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia className="rounded-lg bg-primary/10 text-primary">
              <PlusIcon className="size-6" />
            </EmptyMedia>
            <EmptyTitle>{t("no_bots_title")}</EmptyTitle>
            <EmptyDescription>{t("no_bots_desc")}</EmptyDescription>
          </EmptyHeader>
          <CreateBotDialog>
            <Button>{t("create_bot")}</Button>
          </CreateBotDialog>
        </Empty>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 rise-in-stagger">
          {bots.map((b) => {
            const isActive = b.id === activeBot?.id;
            return (
              <Card key={b.id} className={cn("group cursor-pointer transition-colors hover:border-primary/40", isActive && "border-primary/50 shadow-sm shadow-primary/10")}
                onClick={(e) => {
                  // Don't navigate when clicking inside the dropdown / footer button.
                  if ((e.target as HTMLElement).closest("[data-no-navigate]")) return;
                  switchAndGo(b.id);
                }}
              >
                <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-3">
                  <div className="flex items-center gap-3">
                    <Avatar className="size-9 rounded-md">
                      <AvatarFallback className="rounded-md bg-gradient-to-br from-chart-1/30 to-chart-2/30 text-xs font-medium uppercase text-foreground">
                        {b.name.slice(0, 2)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex flex-col">
                      <CardTitle className="text-base">{b.name}</CardTitle>
                      <span className="font-mono text-[11px] text-muted-foreground">{b.platform}</span>
                    </div>
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" data-no-navigate className="-me-2 text-muted-foreground hover:text-foreground">
                        <MoreHorizontalIcon />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuGroup>
                        <DropdownMenuItem onSelect={() => setActiveBot(b.id)} disabled={isActive}>
                          <CheckIcon />
                          {isActive ? t("already_active") : t("switch_to")}
                        </DropdownMenuItem>
                      </DropdownMenuGroup>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <DropdownMenuItem onSelect={(e) => e.preventDefault()} className="text-destructive focus:text-destructive">
                            <Trash2Icon />
                            {t("delete")}
                          </DropdownMenuItem>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>{t("delete_bot_title")}</AlertDialogTitle>
                            <AlertDialogDescription>{t("delete_bot_desc")}</AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
                            <AlertDialogAction onClick={() => del(b.id, b.name)} disabled={busy === b.id}>
                              {t("delete")}
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </CardHeader>
                <CardContent className="pb-3">
                  <p className="truncate font-mono text-xs text-muted-foreground">{b.id}</p>
                </CardContent>
                <CardFooter className="flex items-center justify-between border-t bg-muted/30 py-3">
                  <StatusBadge status={b.status} />
                  {isActive ? (
                    <span className="text-xs font-medium text-primary">{t("active")}</span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors group-hover:text-primary">
                      {t("switch_to")}
                      <ArrowUpRightIcon className="size-3" />
                    </span>
                  )}
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
