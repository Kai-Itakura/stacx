import { countByFilter, matchesFilter, parseStarFilter } from "~/features/stars/filter";
import { toStarListItems } from "~/features/stars/list-items";
import { StarFilterTabs, StarList } from "~/features/stars/star-list";
import { apiClient } from "~/lib/api.server";
import type { Route } from "./+types/stars";

export function meta(_: Route.MetaArgs) {
  return [{ title: "STAR | StacX" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const client = apiClient(request);
  const [starsRes, projectsRes, tagsRes] = await Promise.all([
    client.api.stars.$get(),
    client.api.projects.$get(),
    client.api.tags.$get(),
  ]);
  const stars = starsRes.ok ? (await starsRes.json()).stars : [];
  const projects = projectsRes.ok ? (await projectsRes.json()).projects : [];
  const tags = tagsRes.ok ? (await tagsRes.json()).tags : [];

  const filter = parseStarFilter(new URL(request.url).searchParams.get("filter"));
  const items = toStarListItems(stars, projects, tags);

  return {
    filter,
    counts: countByFilter(items.map((s) => s.state)),
    stars: items.filter((s) => matchesFilter(s.state, filter)),
  };
}

export default function Stars({ loaderData }: Route.ComponentProps) {
  const { filter, counts, stars } = loaderData;
  return (
    <main className="container mx-auto max-w-4xl p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">STAR</h1>
        <StarFilterTabs current={filter} counts={counts} />
      </div>
      <div className="mt-6">
        <StarList stars={stars} />
      </div>
    </main>
  );
}
