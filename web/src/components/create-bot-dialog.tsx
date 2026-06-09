"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { api } from "@/lib/api";
import { useBots } from "@/lib/bots";
import { useI18n } from "@/lib/i18n/provider";

export function CreateBotDialog({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const { refresh, setActiveBot } = useBots();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.post<{ success: boolean; bot: { id: string } }>("/api/bots", { name });
      await refresh();
      if (res.bot?.id) await setActiveBot(res.bot.id);
      toast.success(`${t("create")} — “${name}”`);
      setName("");
      setOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create bot");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("pair_new_bot")}</DialogTitle>
          <DialogDescription>{t("pair_new_bot_desc")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="mt-2">
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="bot-name">{t("bot_name")}</FieldLabel>
              <Input
                id="bot-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Marketing primary"
                autoFocus
                required
              />
            </Field>
          </FieldGroup>
          <DialogFooter className="mt-6">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              {t("cancel")}
            </Button>
            <Button type="submit" disabled={busy || !name.trim()}>
              {busy && <Spinner data-icon="inline-start" />}
              {t("create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
