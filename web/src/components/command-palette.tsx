"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  CogIcon,
  GroupIcon,
  HashIcon,
  HistoryIcon,
  KeyRoundIcon,
  LanguagesIcon,
  LayoutDashboardIcon,
  MessagesSquareIcon,
  MoonIcon,
  RefreshCcwIcon,
  ServerIcon,
  SunIcon,
  TargetIcon,
  UserIcon,
  UserXIcon,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { useBots } from "@/lib/bots";
import { useI18n } from "@/lib/i18n/provider";

// ⌘K / Ctrl+K command palette. Uses a plain Dialog + Command directly
// (the shadcn CommandDialog renders DialogHeader outside DialogContent
// which breaks Radix's aria wiring and crashes the Next.js error boundary).
export function CommandPalette() {
  const router = useRouter();
  const { t, locale, setLocale } = useI18n();
  const { theme, setTheme } = useTheme();
  const { bots, setActiveBot, activeBot } = useBots();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const go = (href: string) => {
    setOpen(false);
    router.push(href);
  };

  const switchBot = async (id: string) => {
    setOpen(false);
    await setActiveBot(id);
    router.push("/");
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="top-1/3 translate-y-0 overflow-hidden rounded-xl p-0" showCloseButton={false}>
        <DialogHeader className="sr-only">
          <DialogTitle>{t("search")}</DialogTitle>
          <DialogDescription>{t("nav_overview")}</DialogDescription>
        </DialogHeader>
        <Command>
          <CommandInput placeholder={t("search")} />
          <CommandList>
            <CommandEmpty>{t("empty")}</CommandEmpty>

            {bots.length > 0 && (
              <CommandGroup heading={t("bots")}>
                {bots.map((b) => (
                  <CommandItem key={b.id} value={`bot ${b.name}`} onSelect={() => switchBot(b.id)}>
                    <ServerIcon />
                    <span>{b.name}</span>
                    {b.id === activeBot?.id && <span className="ms-auto text-xs text-muted-foreground">{t("active")}</span>}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}

            <CommandSeparator />

            <CommandGroup heading={t("nav_overview")}>
              <CommandItem onSelect={() => go("/")}><LayoutDashboardIcon /> {t("dashboard")}</CommandItem>
              <CommandItem onSelect={() => go("/bots")}><ServerIcon /> {t("bots")}</CommandItem>
            </CommandGroup>

            <CommandGroup heading={t("nav_configuration")}>
              <CommandItem onSelect={() => go("/editor/schedules")}><MessagesSquareIcon /> {t("schedules")}</CommandItem>
              <CommandItem onSelect={() => go("/editor/source-groups")}><GroupIcon /> {t("source_groups")}</CommandItem>
              <CommandItem onSelect={() => go("/editor/target-group")}><TargetIcon /> {t("target_group")}</CommandItem>
              <CommandItem onSelect={() => go("/editor/refresh-groups")}><HashIcon /> {t("refresh_groups")}</CommandItem>
              <CommandItem onSelect={() => go("/editor/excluded")}><UserXIcon /> {t("excluded_members")}</CommandItem>
              <CommandItem onSelect={() => go("/editor/keywords")}><KeyRoundIcon /> {t("keywords")}</CommandItem>
            </CommandGroup>

            <CommandGroup heading={t("nav_operations")}>
              <CommandItem onSelect={() => go("/refresh-services")}><RefreshCcwIcon /> {t("refresh_services")}</CommandItem>
              <CommandItem onSelect={() => go("/migration-history")}><HistoryIcon /> {t("migration_history")}</CommandItem>
              <CommandItem onSelect={() => go("/settings")}><CogIcon /> {t("settings")}</CommandItem>
              <CommandItem onSelect={() => go("/profile")}><UserIcon /> {t("profile")}</CommandItem>
            </CommandGroup>

            <CommandSeparator />

            <CommandGroup heading="Utility">
              <CommandItem onSelect={() => { setOpen(false); setTheme(theme === "dark" ? "light" : "dark"); }}>
                {theme === "dark" ? <SunIcon /> : <MoonIcon />}
                {theme === "dark" ? "Light theme" : "Dark theme"}
              </CommandItem>
              <CommandItem onSelect={() => { setOpen(false); setLocale(locale === "en" ? "ar" : "en"); }}>
                <LanguagesIcon />
                {locale === "en" ? "العربية" : "English"}
              </CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
