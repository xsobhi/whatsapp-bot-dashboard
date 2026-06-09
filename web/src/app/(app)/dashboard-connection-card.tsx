"use client";

import Image from "next/image";
import { CheckCircle2Icon } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/status-badge";
import { useI18n } from "@/lib/i18n/provider";

export function ConnectionCard({ status, qr }: { status: string; qr?: string | null }) {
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
