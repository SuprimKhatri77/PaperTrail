import { cn } from "@/lib/utils";

export function StatusBadge({ status }: { status: "draft" | "published" }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center gap-1.5 rounded-xs px-1.5 text-xs font-medium",
        status === "published" ? "bg-success-soft text-success" : "bg-sunken text-ink-soft",
      )}
    >
      <span
        aria-hidden
        className={cn("size-1.5 rounded-full", status === "published" ? "bg-success" : "bg-ink-muted")}
      />
      {status === "published" ? "Published" : "Draft"}
    </span>
  );
}
