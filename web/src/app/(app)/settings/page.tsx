"use client";

import { useEffect, useState } from "react";
import useSWR from "swr";
import { toast } from "sonner";
import { SaveIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Spinner } from "@/components/ui/spinner";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/page-header";
import { api, fetcher } from "@/lib/api";
import { useI18n } from "@/lib/i18n/provider";
import type { TKey } from "@/lib/i18n/dict";

type Settings = Record<string, unknown>;

export default function SettingsPage() {
  const { t } = useI18n();
  const { data, isLoading, mutate } = useSWR<Settings>("/api/settings", fetcher);
  const [form, setForm] = useState<Settings>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (data) setForm(data);
  }, [data]);

  function set(k: string, v: unknown) {
    setForm((p) => ({ ...p, [k]: v }));
  }

  async function save() {
    setBusy(true);
    try {
      await api.post("/api/settings", form);
      toast.success(t("save"));
      mutate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setBusy(false);
    }
  }

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-12 w-64" />
        <Skeleton className="h-72" />
      </div>
    );
  }

  const presets: { schedule: string; key: TKey }[] = [
    { schedule: "0 * * * *", key: "hourly" },
    { schedule: "0 */6 * * *", key: "every_6h" },
    { schedule: "0 */12 * * *", key: "every_12h" },
    { schedule: "0 0 * * *", key: "daily" },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("settings")}
        description={t("settings_subtitle")}
        actions={
          <Button onClick={save} disabled={busy}>
            {busy ? <Spinner data-icon="inline-start" /> : <SaveIcon data-icon="inline-start" />}
            {t("save")}
          </Button>
        }
      />

      <Tabs defaultValue="features">
        <TabsList>
          <TabsTrigger value="features">{t("features")}</TabsTrigger>
          <TabsTrigger value="migration">{t("migration")}</TabsTrigger>
          <TabsTrigger value="backups">{t("backups")}</TabsTrigger>
          <TabsTrigger value="stability">{t("stability")}</TabsTrigger>
        </TabsList>

        <TabsContent value="features" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>{t("features")}</CardTitle>
              <CardDescription>{t("settings_subtitle")}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col">
              <Toggle k="enable_broadcasts" descKey="enable_broadcasts_desc" titleKey="enable_broadcasts" checked={!!form.enable_broadcasts} onChange={(v) => set("enable_broadcasts", v)} />
              <Toggle k="enable_member_migration" descKey="enable_migration_desc" titleKey="enable_migration" checked={!!form.enable_member_migration} onChange={(v) => set("enable_member_migration", v)} />
              <Toggle k="enable_dm_refresh" descKey="enable_dm_refresh_desc" titleKey="enable_dm_refresh" checked={!!form.enable_dm_refresh} onChange={(v) => set("enable_dm_refresh", v)} />
              <Toggle k="track_migration_history" descKey="track_history_desc" titleKey="track_history" checked={form.track_migration_history !== false} onChange={(v) => set("track_migration_history", v)} />
              <Toggle k="auto_exclude_failed" descKey="auto_exclude_desc" titleKey="auto_exclude" checked={!!form.auto_exclude_failed} onChange={(v) => set("auto_exclude_failed", v)} last />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="migration" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>{t("migration")}</CardTitle>
            </CardHeader>
            <CardContent>
              <FieldGroup>
                <Field>
                  <FieldLabel>{t("cron_schedule")}</FieldLabel>
                  <Input
                    value={(form.migration_schedule as string) || ""}
                    onChange={(e) => set("migration_schedule", e.target.value)}
                    placeholder="0 */6 * * *"
                    className="font-mono"
                  />
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {presets.map((p) => (
                      <Button
                        key={p.schedule}
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => set("migration_schedule", p.schedule)}
                      >
                        {t(p.key)}
                      </Button>
                    ))}
                  </div>
                </Field>
                <NumberField labelKey="max_daily" value={form.max_daily_additions} onChange={(v) => set("max_daily_additions", v)} />
                <NumberField labelKey="max_per_run" value={form.max_per_run} onChange={(v) => set("max_per_run", v)} />
                <NumberField labelKey="ignore_first_n" value={form.ignore_first_n} onChange={(v) => set("ignore_first_n", v)} />
                <Field>
                  <FieldLabel>{t("timezone")}</FieldLabel>
                  <Input
                    value={(form.timezone as string) || ""}
                    onChange={(e) => set("timezone", e.target.value)}
                    placeholder="Asia/Jerusalem"
                    className="font-mono"
                  />
                </Field>
              </FieldGroup>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="backups" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>{t("backups")}</CardTitle>
            </CardHeader>
            <CardContent>
              <FieldGroup>
                <Field>
                  <FieldLabel>{t("cron_schedule")}</FieldLabel>
                  <Input
                    value={(form.backup_schedule as string) || ""}
                    onChange={(e) => set("backup_schedule", e.target.value)}
                    placeholder="0 0 * * *"
                    className="font-mono"
                  />
                </Field>
                <Field>
                  <FieldLabel>{t("backup_dest")}</FieldLabel>
                  <Input
                    value={(form.backup_number as string) || ""}
                    onChange={(e) => set("backup_number", e.target.value)}
                    placeholder="9725XXXXXXXX"
                    className="font-mono"
                  />
                  <FieldDescription>{t("backup_dest_desc")}</FieldDescription>
                </Field>
              </FieldGroup>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="stability" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>{t("stability")}</CardTitle>
            </CardHeader>
            <CardContent>
              <FieldGroup>
                <NumberField labelKey="send_min_interval" value={form.send_min_interval_ms ?? 1500} onChange={(v) => set("send_min_interval_ms", v)} />
                <NumberField labelKey="refresh_cooldown" value={form.refresh_cooldown_ms ?? 30000} onChange={(v) => set("refresh_cooldown_ms", v)} />
                <NumberField labelKey="max_restart" value={form.max_restart_attempts ?? 15} onChange={(v) => set("max_restart_attempts", v)} />
                <Field>
                  <FieldLabel>{t("heartbeat_cron")}</FieldLabel>
                  <Input
                    value={(form.heartbeat_cron as string) || ""}
                    onChange={(e) => set("heartbeat_cron", e.target.value)}
                    placeholder="*/5 * * * *"
                    className="font-mono"
                  />
                </Field>
              </FieldGroup>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Toggle({ titleKey, descKey, checked, onChange, last }: { k: string; titleKey: TKey; descKey: TKey; checked: boolean; onChange: (v: boolean) => void; last?: boolean }) {
  const { t } = useI18n();
  return (
    <div className={`flex items-start justify-between gap-6 py-4 ${last ? "" : "border-b"}`}>
      <div className="flex-1">
        <p className="font-medium">{t(titleKey)}</p>
        <p className="mt-0.5 text-sm text-muted-foreground">{t(descKey)}</p>
      </div>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

function NumberField({ labelKey, value, onChange }: { labelKey: TKey; value: unknown; onChange: (v: number) => void }) {
  const { t } = useI18n();
  return (
    <Field>
      <FieldLabel>{t(labelKey)}</FieldLabel>
      <Input
        type="number"
        value={typeof value === "number" ? value : (value as string) || ""}
        onChange={(e) => onChange(Number(e.target.value))}
        className="font-mono"
      />
    </Field>
  );
}
