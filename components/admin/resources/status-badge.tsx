import { Badge } from "@/components/ui/badge";

/** Published or draft, as dotted text (the site's badge look). */
export function StatusBadge({ status }: { status: "draft" | "published" }) {
  return (
    <Badge tone={status === "published" ? "success" : "neutral"}>
      {status === "published" ? "Published" : "Draft"}
    </Badge>
  );
}
