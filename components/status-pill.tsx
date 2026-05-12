import { StationStatus } from "@/lib/types";

const map: Record<StationStatus, { label: string; className: string }> = {
  healthy: { label: "健康", className: "pill good" },
  warning: { label: "预警", className: "pill warn" },
  critical: { label: "风险", className: "pill bad" },
};

export function StatusPill({ status }: { status: StationStatus }) {
  const item = map[status];

  return <span className={item.className}>{item.label}</span>;
}
