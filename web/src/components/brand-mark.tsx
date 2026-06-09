import { cn } from "@/lib/utils";

export function BrandMark({ size = "sm" }: { size?: "sm" | "md" }) {
  const box = size === "md" ? "size-9" : "size-7";
  return (
    <div className="flex items-center gap-2.5">
      <div
        className={cn(
          "relative grid place-items-center overflow-hidden rounded-md text-primary-foreground shadow-sm shadow-primary/30",
          box,
        )}
        style={{ background: "linear-gradient(135deg, var(--chart-1), var(--chart-2))" }}
      >
        <svg viewBox="0 0 24 24" fill="none" className={size === "md" ? "size-5" : "size-4"} aria-hidden>
          <path
            d="M12 3c-4.97 0-9 3.86-9 8.63 0 1.7.51 3.28 1.4 4.62L3 21l5-1.32c1.2.65 2.56 1.02 4 1.02 4.97 0 9-3.86 9-8.63S16.97 3 12 3z"
            fill="currentColor"
            fillOpacity="0.95"
          />
        </svg>
      </div>
      {size === "md" && (
        <div className="flex flex-col leading-tight">
          <span className="text-sm font-semibold tracking-tight">WhatsApp Bot</span>
          <span className="text-xs text-muted-foreground">Dashboard</span>
        </div>
      )}
    </div>
  );
}
