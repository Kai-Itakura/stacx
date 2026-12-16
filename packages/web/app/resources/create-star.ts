import { parseWithZod } from "@conform-to/zod/v4";
import { starCreateFormSchema } from "~/features/stars/schema";
import { apiClient } from "~/lib/api.server";
import { requireUser } from "~/lib/auth.server";
import type { Route } from "./+types/create-star";

/** action 専用ルート。URL 直打ち（GET）には 404 を返す。 */
export function loader() {
  throw new Response("Not Found", { status: 404 });
}

export async function action({ request }: Route.ActionArgs) {
  await requireUser(request);
  const formData = await request.formData();
  const client = apiClient(request);

  const submission = parseWithZod(formData, { schema: starCreateFormSchema });
  if (submission.status !== "success") return submission.reply();
  const { projectId, situation, task, action, result, tagIds } = submission.value;
  const res = await client.api.stars.$post({
    json: { projectId, situation, task, action, result, tagIds },
  });
  if (!res.ok) return submission.reply({ formErrors: ["STAR の保存に失敗しました"] });
  return submission.reply({ resetForm: true });
}
