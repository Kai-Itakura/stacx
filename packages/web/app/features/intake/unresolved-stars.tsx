import { ChevronRight } from "lucide-react";
import { Link } from "react-router";
import { ProjectBadge } from "~/components/entity-badge";
import type { StarListItem } from "~/features/stars/star-list";
import { StarStateBadge } from "~/features/stars/star-state-badge";

/** 画面 1 の上に置く「未解決の問題」。解決したら A/R を足しに行けるよう、詳細へつなぐ。 */
export function UnresolvedStars({ stars, total }: { stars: StarListItem[]; total: number }) {
  if (stars.length === 0) {
    return (
      <p className="text-muted-foreground py-8 text-center text-sm">
        未解決の問題はありません。下の欄から書き始められます。
      </p>
    );
  }

  return (
    <section className="flex flex-col gap-2" aria-labelledby="unresolved-heading">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="unresolved-heading" className="text-muted-foreground text-xs">
          いま抱えている問題 <span className="tabular-nums">{total}</span>
        </h2>
        {/* タップ領域 24px 以上（WCAG 2.5.8 AA）。横に負マージンを使うと右端で親からはみ出す。 */}
        <Link
          to="/stars?filter=unresolved"
          className="text-primary -my-1.5 px-1 py-1.5 text-xs underline-offset-4 hover:underline"
        >
          すべて見る
        </Link>
      </div>
      <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
        {stars.map((s) => (
          <li key={s.id} className="glass flex flex-col gap-2 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <StarStateBadge state={s.state} />
              <ProjectBadge id={s.projectId} name={s.projectName} active={s.projectActive} />
            </div>
            <Link to={`/stars/${s.id}`} className="font-medium underline-offset-4 hover:underline">
              {s.title}
            </Link>
            {s.subtitle && (
              <p className="text-muted-foreground line-clamp-2 text-sm">{s.subtitle.text}</p>
            )}
            <Link
              to={`/stars/${s.id}`}
              aria-label={`${s.title} の A / R を書く`}
              className="text-open mt-auto inline-flex items-center justify-end gap-0.5 self-end py-1 text-xs"
            >
              A / R を書く
              <ChevronRight className="size-3.5" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
