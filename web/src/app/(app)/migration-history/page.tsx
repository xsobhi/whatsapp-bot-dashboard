"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import useSWR from "swr";
import { toast } from "sonner";
import { SearchIcon, Trash2Icon } from "lucide-react";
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
import { Card, CardContent } from "@/components/ui/card";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/page-header";
import { api, fetcher } from "@/lib/api";
import { useI18n } from "@/lib/i18n/provider";
import { formatDateTime } from "@/lib/format";

type History = { _id: string; number: string; name: string; timestamp: string };
type Page = { history: History[]; total: number; page: number; totalPages: number };

export default function MigrationHistoryPage() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const params = useSearchParams();

  // Hydrate state from URL so deep links survive reload + share.
  const initialSearch = params.get("q") || "";
  const initialPage = Math.max(1, Number(params.get("page") || 1));
  const [search, setSearch] = useState(initialSearch);
  const [page, setPage] = useState(initialPage);

  // Sync state back to URL (debounced via effect).
  useEffect(() => {
    const next = new URLSearchParams();
    if (search) next.set("q", search);
    if (page > 1) next.set("page", String(page));
    const qs = next.toString();
    router.replace(qs ? `?${qs}` : "?", { scroll: false });
  }, [search, page, router]);

  const qs = new URLSearchParams({ page: String(page), limit: "20" });
  if (search) qs.set("search", search);
  const { data, isLoading, mutate } = useSWR<Page>(`/api/migration-history?${qs}`, fetcher);

  async function clearAll() {
    try {
      await api.post("/api/migration-history/clear");
      toast.success(t("clear_history"));
      mutate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("clear_history"));
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("migration_history")}
        description={t("migration_history_subtitle")}
        actions={
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline" size="sm" className="text-destructive hover:text-destructive">
                <Trash2Icon data-icon="inline-start" />
                {t("clear_history")}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{t("clear_history_title")}</AlertDialogTitle>
                <AlertDialogDescription>{t("clear_history_desc")}</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
                <AlertDialogAction onClick={clearAll}>{t("clear_history")}</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <InputGroup className="max-w-md flex-1">
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={t("search")}
          />
        </InputGroup>
        <span className="text-sm text-muted-foreground">
          {data ? `${data.total} · ${t("total")}` : "—"}
        </span>
      </div>

      <Card className="p-0">
        <CardContent className="p-0">
          {isLoading ? (
            <Skeleton className="m-6 h-40" />
          ) : !data || data.history.length === 0 ? (
            <p className="px-6 py-12 text-center text-sm text-muted-foreground">{t("no_history")}</p>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>{t("number")}</TableHead>
                    <TableHead>{t("name")}</TableHead>
                    <TableHead className="text-end">{t("added_at")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.history.map((h) => (
                    <TableRow key={h._id}>
                      <TableCell className="font-mono tabular-nums">{h.number}</TableCell>
                      <TableCell>{h.name}</TableCell>
                      <TableCell className="text-end text-xs text-muted-foreground">
                        {formatDateTime(h.timestamp, locale)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {data.totalPages > 1 && (
                <div className="flex items-center justify-between border-t bg-muted/30 px-4 py-3">
                  <span className="text-xs text-muted-foreground">
                    {data.page} / {data.totalPages}
                  </span>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                      {t("previous")}
                    </Button>
                    <Button variant="outline" size="sm" disabled={page >= data.totalPages} onClick={() => setPage((p) => p + 1)}>
                      {t("next")}
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
