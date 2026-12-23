import { Link } from "react-router";
import { ProjectBadge, TagBadge } from "~/components/entity-badge";
import { toLocalDay } from "~/lib/format-date";
import type { StarFilter } from "./filter";
import type { StarState } from "./schema";
import { StarStateBadge } from "./star-state-badge";

/** STAR 一覧の表示用アイテム（route loader が RPC レスポンスから整形して渡す）。 */
export type StarListItem = {
  id: string;
  title: string;
  subtitle: { letter: string; text: string } | null;
  state: StarState;
  createdAt: string;
  projectId: string;
  projectName: string;
  /** 所属プロジェクトが進行中か（終了日が未設定）。 */
  projectActive: boolean;
  tagNames: string[];
};

/** STAR 一覧（作成日の降順）。純表示コンポーネント。 */
export function StarList({ stars }: { stars: StarListItem[] }) {
  if (stars.length === 0) {
    return (
      <div className="text-center">
        <p className="text-muted-foreground">まだ STAR がありません。</p>
        <Link to="/" className="text-primary mt-2 inline-block underline-offset-4 hover:underline">
          最初の STAR を書く
        </Link>
      </div>
    );
  }

  return (
    <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
      {stars.map((s) => (
        <li key={s.id} className="glass flex flex-col gap-2 p-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <StarStateBadge state={s.state} />
            {s.tagNames.map((name) => (
              <TagBadge key={name} name={name} />
            ))}
          </div>
          <Link to={`/stars/${s.id}`} className="font-medium underline-offset-4 hover:underline">
            {s.title}
          </Link>
          {s.subtitle && (
            <p className="text-muted-foreground line-clamp-2 text-sm">
              <span className="mr-1 font-medium">{s.subtitle.letter}</span>
              {s.subtitle.text}
            </p>
          )}
          <div className="mt-auto flex items-center justify-between gap-2 border-t pt-2">
            <ProjectBadge id={s.projectId} name={s.projectName} active={s.projectActive} />
            <time className="text-muted-foreground shrink-0 text-xs">
              {toLocalDay(s.createdAt)}
            </time>
          </div>
        </li>
      ))}
    </ul>
  );
}

const TABS: { filter: StarFilter; label: string; to: string }[] = [
  { filter: "all", label: "すべて", to: "/stars" },
  { filter: "unresolved", label: "未解決", to: "/stars?filter=unresolved" },
  { filter: "complete", label: "完成", to: "/stars?filter=complete" },
];

/** すべて / 未解決 / 完成 の切り替え。URL の検索パラメータで持つので、戻る操作で元に戻る。 */
export function StarFilterTabs({
  current,
  counts,
}: {
  current: StarFilter;
  counts: Record<StarFilter, number>;
}) {
  return (
    <nav aria-label="STAR の絞り込み" className="well inline-flex rounded-full p-1">
      {TABS.map(({ filter, label, to }) => {
        const active = filter === current;
        return (
          <Link
            key={filter}
            to={to}
            aria-current={active ? "page" : undefined}
            className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-sm transition-colors ${
              active ? "bg-card text-foreground" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {label}
            <span className="text-xs tabular-nums">{counts[filter]}</span>
          </Link>
        );
      })}
    </nav>
  );
}
