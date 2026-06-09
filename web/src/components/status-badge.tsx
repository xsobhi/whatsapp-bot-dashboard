"use client";

import { StatusDot } from "@/components/status-dot";
import { useI18n } from "@/lib/i18n/provider";
import type { TKey } from "@/lib/i18n/dict";
import { cn } from "@/lib/utils";

const KEYS: Record<string, TKey> = {
  ready: "status_ready",
  authenticated: "status_authenticated",
  loading: "status_loading",
  restarting: "status_restarting",
  disconnected: "status_disconnected",
  quarantined: "status_quarantined",
  error: "status_error",
};

const TONE: Record<string, string> = {
  ready: "border-primary/30 bg-primary/10 text-primary",
  authenticated: "border-primary/30 bg-primary/10 text-primary",
  loading: "border-amber-500/30 bg-amber-500/10 text-amber-400",
  restarting: "border-amber-500/30 bg-amber-500/10 text-amber-400",
  disconnected: "border-border bg-muted/40 text-muted-foreground",
  quarantined: "border-destructive/30 bg-destructive/10 text-destructive",
  error: "border-destructive/30 bg-destructive/10 text-destructive",
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const { t } = useI18n();
  const tk = KEYS[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium",
        TONE[status] || "border-border bg-muted/40 text-muted-foreground",
        className,
      )}
    >
      <StatusDot status={status} size="xs" />
      {tk ? t(tk) : status}
    </span>
  );
}
