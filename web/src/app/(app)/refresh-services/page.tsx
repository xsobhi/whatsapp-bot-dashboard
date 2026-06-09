"use client";

import { useState } from "react";
import useSWR from "swr";
import { toast } from "sonner";
import { PencilIcon, PlusIcon, RefreshCcwIcon, Trash2Icon, ZapIcon } from "lucide-react";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { PageHeader } from "@/components/page-header";
import { api, fetcher } from "@/lib/api";
import { useI18n } from "@/lib/i18n/provider";

type Service = {
  _id: string;
  name: string;
  prefix: string;
  url: string;
  phoneField?: string;
  method: string;
  successKeyword?: string;
  enabled: boolean;
};

export default function RefreshServicesPage() {
  const { t } = useI18n();
  const { data, isLoading, mutate } = useSWR<{ success: boolean; services: Service[] }>("/api/refresh-services", fetcher);
  const services = data?.services || [];
  const [initBusy, setInitBusy] = useState(false);

  async function del(id: string, name: string) {
    try {
      await api.del(`/api/refresh-services/${id}`);
      toast.success(`${t("delete")} — ${name}`);
      mutate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    }
  }

  async function toggle(svc: Service) {
    try {
      await api.put(`/api/refresh-services/${svc._id}`, { enabled: !svc.enabled });
      mutate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Toggle failed");
    }
  }

  async function initDefaults() {
    setInitBusy(true);
    try {
      await api.post("/api/refresh-services/init-defaults");
      toast.success(t("seed_defaults"));
      mutate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setInitBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("refresh_services")}
        description={t("refresh_services_subtitle")}
        actions={
          <div className="flex gap-2">
            <Button variant="outline" onClick={initDefaults} disabled={initBusy} size="sm">
              {initBusy ? <Spinner data-icon="inline-start" /> : <ZapIcon data-icon="inline-start" />}
              {t("seed_defaults")}
            </Button>
            <ServiceDialog onSaved={() => mutate()}>
              <Button>
                <PlusIcon data-icon="inline-start" />
                {t("new_service")}
              </Button>
            </ServiceDialog>
          </div>
        }
      />

      {isLoading ? (
        <Skeleton className="h-40" />
      ) : services.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia className="rounded-lg bg-primary/10 text-primary">
              <RefreshCcwIcon className="size-6" />
            </EmptyMedia>
            <EmptyTitle>{t("no_services")}</EmptyTitle>
            <EmptyDescription>{t("no_services_desc")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 rise-in-stagger">
          {services.map((svc) => (
            <Card key={svc._id}>
              <CardHeader className="flex flex-row items-start justify-between space-y-0">
                <div className="flex items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-md border bg-muted font-mono text-sm font-semibold">
                    {svc.prefix}
                  </span>
                  <div>
                    <CardTitle className="text-base">{svc.name}</CardTitle>
                    <CardDescription className="font-mono text-[11px]">{svc.url}</CardDescription>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <ServiceDialog svc={svc} onSaved={() => mutate()}>
                    <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-foreground">
                      <PencilIcon />
                    </Button>
                  </ServiceDialog>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive">
                        <Trash2Icon />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>{t("delete")} — {svc.name}?</AlertDialogTitle>
                        <AlertDialogDescription>{t("delete_user_desc")}</AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
                        <AlertDialogAction onClick={() => del(svc._id, svc.name)}>{t("delete")}</AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline">{svc.method}</Badge>
                  <span className="text-xs text-muted-foreground">{svc.phoneField || "phone_number"}</span>
                </div>
              </CardContent>
              <CardFooter className="flex items-center justify-between border-t bg-muted/30 py-3">
                <span className={`text-xs font-medium ${svc.enabled ? "text-primary" : "text-muted-foreground"}`}>
                  {svc.enabled ? t("active") : t("disabled")}
                </span>
                <Switch checked={svc.enabled} onCheckedChange={() => toggle(svc)} />
              </CardFooter>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function ServiceDialog({ children, svc, onSaved }: { children: React.ReactNode; svc?: Service; onSaved: () => void }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState(svc?.name || "");
  const [prefix, setPrefix] = useState(svc?.prefix || "");
  const [url, setUrl] = useState(svc?.url || "");
  const [phoneField, setPhoneField] = useState(svc?.phoneField || "phone_number");
  const [method, setMethod] = useState(svc?.method || "POST");
  const [successKeyword, setSuccessKeyword] = useState(svc?.successKeyword || '"status":true');
  const [enabled, setEnabled] = useState(svc?.enabled ?? true);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    try {
      const body = { name, prefix, url, phoneField, method, successKeyword, enabled, headers: {} };
      if (svc) await api.put(`/api/refresh-services/${svc._id}`, body);
      else await api.post("/api/refresh-services", body);
      toast.success(t("save"));
      onSaved();
      setOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{svc ? t("edit_service") : t("new_refresh_service")}</DialogTitle>
          <DialogDescription>{t("refresh_services_subtitle")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="mt-2">
          <FieldGroup>
            <Field>
              <FieldLabel>{t("name")}</FieldLabel>
              <Input value={name} onChange={(e) => setName(e.target.value)} required />
            </Field>
            <Field>
              <FieldLabel>{t("prefix")}</FieldLabel>
              <Input value={prefix} onChange={(e) => setPrefix(e.target.value)} placeholder="!" className="font-mono" required />
            </Field>
            <Field>
              <FieldLabel>{t("endpoint")}</FieldLabel>
              <Input value={url} onChange={(e) => setUrl(e.target.value)} type="url" required className="font-mono" />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel>{t("method")}</FieldLabel>
                <Select value={method} onValueChange={setMethod}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="POST">POST</SelectItem>
                      <SelectItem value="GET">GET</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
              <Field>
                <FieldLabel>{t("phone_param")}</FieldLabel>
                <Input value={phoneField} onChange={(e) => setPhoneField(e.target.value)} className="font-mono" />
              </Field>
            </div>
            <Field>
              <FieldLabel>{t("success_keyword")}</FieldLabel>
              <Input value={successKeyword} onChange={(e) => setSuccessKeyword(e.target.value)} className="font-mono" />
              <FieldDescription>Substring searched in response to determine success.</FieldDescription>
            </Field>
            <div className="flex items-center justify-between border-t pt-4">
              <span className="text-sm font-medium">{t("enabled")}</span>
              <Switch checked={enabled} onCheckedChange={setEnabled} />
            </div>
          </FieldGroup>
          <DialogFooter className="mt-6">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              {t("cancel")}
            </Button>
            <Button type="submit" disabled={busy}>
              {busy && <Spinner data-icon="inline-start" />}
              {svc ? t("save_changes") : t("create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
