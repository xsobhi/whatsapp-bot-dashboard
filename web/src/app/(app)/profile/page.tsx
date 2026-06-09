"use client";

import { useState } from "react";
import { toast } from "sonner";
import { SaveIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { PageHeader } from "@/components/page-header";
import { api } from "@/lib/api";
import { useCurrentUser } from "@/lib/user";
import { useI18n } from "@/lib/i18n/provider";

export default function ProfilePage() {
  const { t } = useI18n();
  const user = useCurrentUser();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const dirty = !!(username.trim() || password);

  async function save() {
    setBusy(true);
    try {
      const body: Record<string, string> = {};
      if (username.trim()) body.username = username.trim();
      if (password) body.password = password;
      if (!Object.keys(body).length) return;
      await api.put("/api/profile", body);
      toast.success(t("save"));
      setPassword("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("profile")} description={t("profile_subtitle")} />

      <Card className="max-w-2xl">
        <CardHeader>
          <div className="flex items-center gap-3">
            <Avatar className="size-10 rounded-md">
              <AvatarFallback className="rounded-md bg-secondary font-medium uppercase">
                {user?.username?.slice(0, 2) || "?"}
              </AvatarFallback>
            </Avatar>
            <div>
              <CardTitle>{user?.username || "—"}</CardTitle>
              <CardDescription>{user?.role || "?"}</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <Field>
              <FieldLabel>{t("username")}</FieldLabel>
              <Input value={username} onChange={(e) => setUsername(e.target.value)} placeholder={user?.username || ""} />
              <FieldDescription>{t("keep_username")}</FieldDescription>
            </Field>
            <Field>
              <FieldLabel>{t("new_password")}</FieldLabel>
              <Input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
              />
              <FieldDescription>{t("keep_password")}</FieldDescription>
            </Field>
          </FieldGroup>
        </CardContent>
        <CardFooter className="flex items-center justify-between gap-3 border-t bg-muted/30 py-3">
          <span className="text-xs text-muted-foreground">
            {dirty ? t("ready_to_save") : t("no_changes")}
          </span>
          <Button onClick={save} disabled={busy || !dirty} size="sm">
            {busy ? <Spinner data-icon="inline-start" /> : <SaveIcon data-icon="inline-start" />}
            {t("save")}
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
