import { redirect } from "react-router";
import { z } from "zod";
import { requireAnyStarField, starEditFormObject, starTitle } from "~/features/stars/schema";
import { StarDetail, type StarDetailData } from "~/features/stars/star-detail";
import { handleAction, unexpectedErrorSubmissionReply } from "~/lib/action-dispatcher.server";
import { apiClient } from "~/lib/api.server";
import { requireUser } from "~/lib/auth.server";
import type { Route } from "./+types/stars.$id";

const actionSchema = z.discriminatedUnion("intent", [
  requireAnyStarField(starEditFormObject.extend({ intent: z.literal("edit") })),
  z.object({ intent: z.literal("delete") }),
]);

export function meta(_: Route.MetaArgs) {
  return [{ title: "STAR | StacX" }];
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const client = apiClient(request);
  const [starRes, projectsRes, tagsRes] = await Promise.all([
    client.api.stars[":id"].$get({ param: { id: params.id } }),
    client.api.projects.$get(),
    client.api.tags.$get(),
  ]);
  if (!starRes.ok) throw new Response("Not Found", { status: 404 });

  const { star } = await starRes.json();
  const projects = projectsRes.ok ? (await projectsRes.json()).projects : [];
  const tags = tagsRes.ok ? (await tagsRes.json()).tags : [];
  const project = projects.find((p) => p.id === star.projectId);

  const detail: StarDetailData = {
    id: star.id,
    title: starTitle(star),
    state: star.state,
    values: {
      situation: star.situation ?? "",
      task: star.task ?? "",
      action: star.action ?? "",
      result: star.result ?? "",
      notes: star.notes ?? "",
    },
    tagIds: star.tagIds,
    projectId: star.projectId,
    projectName: project?.name ?? "（不明なプロジェクト）",
    projectActive: project?.endDate == null,
    createdAt: star.createdAt,
  };

  return { star: detail, tags };
}

export async function action({ request, params }: Route.ActionArgs) {
  await requireUser(request);
  const client = apiClient(request);

  return handleAction(request, actionSchema, {
    edit: async (value, submissionReply) => {
      try {
        const res = await client.api.stars[":id"].$put({
          param: { id: params.id },
          json: {
            situation: value.situation ?? "",
            task: value.task ?? "",
            action: value.action ?? "",
            result: value.result ?? "",
            notes: value.notes ?? "",
            tagIds: value.tagIds,
          },
        });
        if (!res.ok) return submissionReply({ formErrors: ["STAR の保存に失敗しました"] });
        return redirect("/stars");
      } catch (error) {
        console.error(error);
        return unexpectedErrorSubmissionReply(submissionReply);
      }
    },
    delete: async (_, submissionReply) => {
      try {
        const res = await client.api.stars[":id"].$delete({ param: { id: params.id } });
        if (!res.ok) return submissionReply({ formErrors: ["STAR の削除に失敗しました"] });
        return redirect("/stars");
      } catch (error) {
        console.error(error);
        return unexpectedErrorSubmissionReply(submissionReply);
      }
    },
  });
}

export default function StarDetailRoute({ loaderData }: Route.ComponentProps) {
  const { star, tags } = loaderData;
  return (
    <main className="container mx-auto max-w-4xl p-6">
      <StarDetail star={star} tags={tags} />
    </main>
  );
}
