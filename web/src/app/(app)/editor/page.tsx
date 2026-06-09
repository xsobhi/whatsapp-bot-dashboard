"use client";

import Link from "next/link";
import {
  ArrowUpRightIcon,
  GroupIcon,
  HashIcon,
  KeyRoundIcon,
  MessagesSquareIcon,
  TargetIcon,
  UserXIcon,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/page-header";
import { useI18n } from "@/lib/i18n/provider";
import type { TKey } from "@/lib/i18n/dict";

const ITEMS: { slug: string; titleKey: TKey; descKey: TKey; icon: typeof GroupIcon }[] = [
  { slug: "schedules", titleKey: "schedules", descKey: "schedules_desc", icon: MessagesSquareIcon },
  { slug: "source-groups", titleKey: "source_groups", descKey: "source_groups_desc", icon: GroupIcon },
  { slug: "target-group", titleKey: "target_group", descKey: "target_group_desc", icon: TargetIcon },
  { slug: "refresh-groups", titleKey: "refresh_groups", descKey: "refresh_groups_desc", icon: HashIcon },
  { slug: "excluded", titleKey: "excluded_members", descKey: "excluded_desc", icon: UserXIcon },
  { slug: "keywords", titleKey: "keywords", descKey: "keywords_desc", icon: KeyRoundIcon },
];

export default function EditorIndex() {
  const { t } = useI18n();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("editor")} description={t("editor_subtitle")} />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 rise-in-stagger">
        {ITEMS.map((item) => (
          <Link key={item.slug} href={`/editor/${item.slug}`} className="group focus:outline-none">
            <Card className="h-full transition-colors group-hover:border-primary/50">
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div className="flex size-10 items-center justify-center rounded-md bg-primary/10 text-primary">
                    <item.icon className="size-5" />
                  </div>
                  <ArrowUpRightIcon className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
                </div>
                <CardTitle className="pt-2">{t(item.titleKey)}</CardTitle>
                <CardDescription>{t(item.descKey)}</CardDescription>
              </CardHeader>
              <CardContent>
                <code className="text-xs text-muted-foreground">/editor/{item.slug}</code>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
