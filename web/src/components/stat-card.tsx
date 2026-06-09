import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

const TONE: Record<string, { ring: string; chip: string; text: string }> = {
  mint:    { ring: "ring-chart-1/40", chip: "bg-chart-1/15", text: "text-chart-1" },
  blue:    { ring: "ring-chart-2/40", chip: "bg-chart-2/15", text: "text-chart-2" },
  amber:   { ring: "ring-chart-3/40", chip: "bg-chart-3/15", text: "text-chart-3" },
  magenta: { ring: "ring-chart-4/40", chip: "bg-chart-4/15", text: "text-chart-4" },
  coral:   { ring: "ring-chart-5/40", chip: "bg-chart-5/15", text: "text-chart-5" },
};

export function StatCard({
  tone = "mint",
  label,
  value,
  icon: Icon,
  hint,
}: {
  tone?: keyof typeof TONE;
  label: string;
  value: number | undefined | null;
  icon: React.ComponentType<{ className?: string }>;
  hint?: string;
}) {
  const t = TONE[tone];
  return (
    <Card className="relative overflow-hidden transition-shadow hover:shadow-md">
      <span
        className="pointer-events-none absolute -end-10 -top-10 h-32 w-32 rounded-full opacity-50 blur-3xl"
        style={{ background: `var(--chart-${{ mint: 1, blue: 2, amber: 3, magenta: 4, coral: 5 }[tone]})` }}
        aria-hidden
      />
      <CardContent className="relative flex flex-col gap-3 p-5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-muted-foreground">{label}</span>
          <span className={cn("grid size-8 place-items-center rounded-md ring-1", t.chip, t.ring)}>
            <Icon className={cn("size-4", t.text)} />
          </span>
        </div>
        <div className="flex items-end justify-between">
          <span className="nums text-3xl font-semibold tracking-tight">
            {typeof value === "number" ? value : <Skeleton className="h-9 w-12" />}
          </span>
          {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
        </div>
      </CardContent>
    </Card>
  );
}
