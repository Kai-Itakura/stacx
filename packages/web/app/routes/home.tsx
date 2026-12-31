import { useEffect, useRef, useState } from "react";
import { EmptyProjectState } from "~/features/intake/empty-project-state";
import { QuickIntake } from "~/features/intake/quick-intake";
import { UnresolvedStars } from "~/features/intake/unresolved-stars";
import { toStarListItems } from "~/features/stars/list-items";
import { apiClient } from "~/lib/api.server";
import type { Route } from "./+types/home";

const UNRESOLVED_LIMIT = 6;

export function meta() {
  return [
    { title: "StacX" },
    { name: "description", content: "問題と解決を STAR で書き留め、職務経歴書へ" },
  ];
}

export async function loader({ request }: Route.LoaderArgs) {
  const client = apiClient(request);
  const [projectsRes, tagsRes, starsRes] = await Promise.all([
    client.api.projects.$get(),
    client.api.tags.$get(),
    client.api.stars.$get(),
  ]);
  const projects = projectsRes.ok ? (await projectsRes.json()).projects : [];
  const tags = tagsRes.ok ? (await tagsRes.json()).tags : [];
  const stars = starsRes.ok ? (await starsRes.json()).stars : [];

  // listStars が作成日の降順で返すため、並べ替えずに先頭を取る。
  const unresolvedStars = stars.filter((s) => s.state === "unresolved");
  const unresolved = toStarListItems(unresolvedStars.slice(0, UNRESOLVED_LIMIT), projects, tags);

  return { projects, tags, unresolved, unresolvedCount: unresolvedStars.length };
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const { projects, tags, unresolved, unresolvedCount } = loaderData;
  const composerRef = useRef<HTMLDivElement>(null);
  const [composerHeight, setComposerHeight] = useState(0);

  // Composer の高さはタグの折り返しと本文の行数で変わるため、下余白は定数にできない。
  useEffect(() => {
    const el = composerRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setComposerHeight(entry.contentRect.height));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  if (projects.length === 0) {
    return (
      <main className="container mx-auto max-w-2xl p-6">
        <EmptyProjectState />
      </main>
    );
  }

  return (
    <>
      <main
        className="container mx-auto min-h-0 flex-1 overflow-y-auto p-4 md:max-w-2xl md:p-6"
        style={{ paddingBottom: composerHeight }}
      >
        <UnresolvedStars stars={unresolved} total={unresolvedCount} />
      </main>

      {/* 4.25rem はボトムタブバーの実寸（bottom 0.75rem + 高さ 3.5rem）。 */}
      <div
        ref={composerRef}
        className="bg-background/80 fixed inset-x-0 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-20 backdrop-blur-sm md:bottom-0"
      >
        <div className="container mx-auto px-4 pt-2 pb-3 md:max-w-2xl md:px-6">
          <QuickIntake projects={projects} tags={tags} />
        </div>
      </div>
    </>
  );
}
