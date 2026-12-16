import type { StarFields, StarState } from "./schema";
import { starSubtitle, starTitle } from "./schema";
import type { StarListItem } from "./star-list";

type ApiStar = StarFields & {
  id: string;
  projectId: string;
  tagIds: string[];
  state: StarState;
  createdAt: string;
};
type ApiProject = { id: string; name: string; endDate: string | null };
type ApiTag = { id: string; name: string };

/** API の STAR を、プロジェクト名・タグ名を引いて一覧の表示用に整形する。順序は保つ。 */
export function toStarListItems(
  stars: ApiStar[],
  projects: ApiProject[],
  tags: ApiTag[],
): StarListItem[] {
  const projectById = new Map(projects.map((p) => [p.id, p]));
  const tagName = new Map(tags.map((t) => [t.id, t.name]));
  return stars.map((s) => ({
    id: s.id,
    title: starTitle(s),
    subtitle: starSubtitle(s),
    state: s.state,
    createdAt: s.createdAt,
    projectId: s.projectId,
    projectName: projectById.get(s.projectId)?.name ?? "（不明なプロジェクト）",
    projectActive: projectById.get(s.projectId)?.endDate == null,
    tagNames: s.tagIds.map((id) => tagName.get(id)).filter((n): n is string => n != null),
  }));
}
