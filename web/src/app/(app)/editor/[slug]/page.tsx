"use client";

import { use } from "react";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ChevronLeftIcon } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { ScheduleEditor } from "@/components/editors/schedule-editor";
import { TextListEditor } from "@/components/editors/text-list-editor";
import { SingleEditor } from "@/components/editors/single-editor";
import { ExcludedEditor } from "@/components/editors/excluded-editor";
import { KeywordsEditor } from "@/components/editors/keywords-editor";
import { useI18n } from "@/lib/i18n/provider";
import type { TKey } from "@/lib/i18n/dict";

type Slug = "schedules" | "source-groups" | "target-group" | "refresh-groups" | "excluded" | "keywords";

const SLUG_META: Record<Slug, { Component: React.ComponentType<{ slug: string }>; titleKey: TKey; descKey: TKey }> = {
  "schedules": { Component: ScheduleEditor, titleKey: "schedules", descKey: "schedules_desc" },
  "source-groups": { Component: TextListEditor, titleKey: "source_groups", descKey: "source_groups_desc" },
  "target-group": { Component: SingleEditor, titleKey: "target_group", descKey: "target_group_desc" },
  "refresh-groups": { Component: TextListEditor, titleKey: "refresh_groups", descKey: "refresh_groups_desc" },
  "excluded": { Component: ExcludedEditor, titleKey: "excluded_members", descKey: "excluded_desc" },
  "keywords": { Component: KeywordsEditor, titleKey: "keywords", descKey: "keywords_desc" },
};

export default function EditorBySlug({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const { t, dir } = useI18n();
  const meta = SLUG_META[slug as Slug];
  if (!meta) notFound();
  const { Component, titleKey, descKey } = meta;

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/editor"
        className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ChevronLeftIcon
          className="size-4"
          style={dir === "rtl" ? { transform: "rotate(180deg)" } : undefined}
        />
        {t("back_to_editor")}
      </Link>
      <PageHeader title={t(titleKey)} description={t(descKey)} />
      <div className="rise-in">
        <Component slug={slug} />
      </div>
    </div>
  );
}
