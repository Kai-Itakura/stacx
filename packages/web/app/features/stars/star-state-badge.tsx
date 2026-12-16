import { CircleCheck, CircleDashed, CircleDot, CircleHelp, type LucideIcon } from "lucide-react";
import { Badge } from "~/components/ui/badge";
import type { StarState } from "./schema";

/** 状態の色は 未解決 = 琥珀 / 完成 = 緑 の 2 つだけ。残りの状態はアイコンの形で区別する。 */
const STATE_BADGE: Record<
  StarState,
  { label: string; variant: "open" | "complete" | "outline"; icon: LucideIcon }
> = {
  unresolved: { label: "未解決", variant: "open", icon: CircleDot },
  in_progress: { label: "解決中", variant: "outline", icon: CircleDashed },
  missing_context: { label: "背景未記入", variant: "outline", icon: CircleHelp },
  complete: { label: "完成", variant: "complete", icon: CircleCheck },
};

export const STATE_LABEL: Record<StarState, string> = Object.fromEntries(
  Object.entries(STATE_BADGE).map(([state, { label }]) => [state, label]),
) as Record<StarState, string>;

export function StarStateBadge({ state }: { state: StarState }) {
  const { label, variant, icon: Icon } = STATE_BADGE[state];
  return (
    <Badge variant={variant}>
      <Icon />
      {label}
    </Badge>
  );
}
