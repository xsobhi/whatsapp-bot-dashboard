"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { ChevronRightIcon } from "lucide-react";
import { useI18n } from "@/lib/i18n/provider";
import type { TKey } from "@/lib/i18n/dict";

const KEY_MAP: Record<string, TKey> = {
  bots: "bots",
  settings: "settings",
  profile: "profile",
  editor: "editor",
  schedules: "schedules",
  "source-groups": "source_groups",
  "target-group": "target_group",
  "refresh-groups": "refresh_groups",
  excluded: "excluded_members",
  keywords: "keywords",
  "refresh-services": "refresh_services",
  "migration-history": "migration_history",
  users: "users",
};

export function Breadcrumb() {
  const pathname = usePathname();
  const { t, dir } = useI18n();
  const parts = pathname.split("/").filter(Boolean);

  const labelFor = (p: string): string => {
    const key = KEY_MAP[p];
    return key ? t(key) : p;
  };

  if (parts.length === 0) {
    return <span className="text-sm font-medium">{t("dashboard")}</span>;
  }

  const crumbs = parts
    .filter((p) => p !== "admin")
    .map((p, i) => ({
      label: labelFor(p),
      href: "/" + parts.slice(0, i + 1).join("/"),
      last: i === parts.length - 1,
    }));

  const Chevron = () => (
    <ChevronRightIcon
      className="size-3.5 text-muted-foreground/60"
      style={dir === "rtl" ? { transform: "rotate(180deg)" } : undefined}
    />
  );

  return (
    <nav className="flex items-center gap-1 text-sm">
      <Link href="/" className="text-muted-foreground hover:text-foreground">{t("dashboard")}</Link>
      {crumbs.map((c) => (
        <div key={c.href} className="flex items-center gap-1">
          <Chevron />
          {c.last ? (
            <span className="font-medium">{c.label}</span>
          ) : (
            <Link href={c.href} className="text-muted-foreground hover:text-foreground">{c.label}</Link>
          )}
        </div>
      ))}
    </nav>
  );
}
