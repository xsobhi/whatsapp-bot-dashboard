"use client";

import { useState } from "react";
import useSWR from "swr";
import { toast } from "sonner";
import { SaveIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { api, fetcher } from "@/lib/api";
import { useI18n } from "@/lib/i18n/provider";

export function useEditorData<T>(slug: string) {
  return useSWR<T>(`/api/editor/${slug}`, fetcher);
}

export function EditorShell({
  children,
  onSave,
  busy,
  dirty,
}: {
  children: React.ReactNode;
  onSave: () => Promise<void>;
  busy: boolean;
  dirty: boolean;
}) {
  const { t } = useI18n();
  return (
    <Card>
      <CardContent className="pt-6">{children}</CardContent>
      <CardFooter className="flex items-center justify-between gap-3 border-t bg-muted/30 py-3">
        <span className="text-xs text-muted-foreground">
          {dirty ? t("unsaved") : t("all_saved")}
        </span>
        <Button onClick={onSave} disabled={busy || !dirty} size="sm">
          {busy ? <Spinner data-icon="inline-start" /> : <SaveIcon data-icon="inline-start" />}
          {t("save")}
        </Button>
      </CardFooter>
    </Card>
  );
}

export function EditorSkeleton() {
  return (
    <Card>
      <CardContent className="flex flex-col gap-3 pt-6">
        <Skeleton className="h-10" />
        <Skeleton className="h-10" />
        <Skeleton className="h-10" />
      </CardContent>
    </Card>
  );
}

export async function saveEditor<T>(slug: string, body: T): Promise<boolean> {
  try {
    await api.post(`/api/editor/${slug}`, body);
    toast.success("Saved");
    return true;
  } catch (err) {
    toast.error(err instanceof Error ? err.message : "Save failed");
    return false;
  }
}

export function useDirtyState<T>(initial: T) {
  const [value, setValue] = useState<T>(initial);
  const [savedAt, setSavedAt] = useState<T>(initial);
  const dirty = JSON.stringify(value) !== JSON.stringify(savedAt);
  return { value, setValue, savedAt, setSavedAt, dirty };
}
