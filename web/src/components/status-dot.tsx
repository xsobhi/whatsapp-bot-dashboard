import { cn } from "@/lib/utils";

const COLOR: Record<string, string> = {
  ready: "text-primary",
  authenticated: "text-primary",
  loading: "text-amber-400",
  restarting: "text-amber-400",
  disconnected: "text-zinc-500",
  quarantined: "text-destructive",
  error: "text-destructive",
};

const PULSING = new Set(["ready", "authenticated", "loading", "restarting"]);

export function StatusDot({ status, size = "sm", className }: { status: string; size?: "xs" | "sm" | "md"; className?: string }) {
  const colorClass = COLOR[status] || "text-zinc-500";
  const sizePx = size === "xs" ? "size-1.5" : size === "md" ? "size-2.5" : "size-2";
  return (
    <span
      className={cn("relative inline-flex items-center justify-center", className)}
      aria-label={`status: ${status}`}
    >
      <span className={cn("inline-block rounded-full bg-current", sizePx, colorClass)} />
      {PULSING.has(status) && (
        <span className={cn("absolute inline-flex rounded-full opacity-50", sizePx, colorClass, "signal-pulse")} />
      )}
    </span>
  );
}
