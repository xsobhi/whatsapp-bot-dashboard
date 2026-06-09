"use client";

import { useState } from "react";
import {
  CloudUploadIcon,
  LogOutIcon,
  MoreHorizontalIcon,
  PlayIcon,
  RotateCcwIcon,
  ShieldOffIcon,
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
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { StatusBadge } from "@/components/status-badge";
import { useI18n } from "@/lib/i18n/provider";

interface Props {
  status: string;
  quarantined: boolean;
  busy: string | null;
  act: (name: string, path: string, msg: string) => void | Promise<void>;
}

export function DashboardActionBar({ status, quarantined, busy, act }: Props) {
  const { t } = useI18n();
  const [unpairOpen, setUnpairOpen] = useState(false);

  return (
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
  );
}
