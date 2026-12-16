import { getFormProps, getTextareaProps, type SubmissionResult, useForm } from "@conform-to/react";
import { getZodConstraint, parseWithZod } from "@conform-to/zod/v4";
import { ChevronLeft, Plus } from "lucide-react";
import { useRef } from "react";
import { Form, useActionData, useFetcher, useNavigation } from "react-router";
import { BackLink } from "~/components/back-link";
import { ProjectBadge } from "~/components/entity-badge";
import { Button } from "~/components/ui/button";
import { Textarea } from "~/components/ui/textarea";
import type { IntakeTag } from "~/features/intake/schema";
import TagField from "~/features/intake/tag-field";
import { toLocalDay } from "~/lib/format-date";
import {
  appendNoteLine,
  STAR_FIELD_LABELS,
  STAR_KEYS,
  type StarState,
  starEditFormSchema,
} from "./schema";
import { StarStateBadge } from "./star-state-badge";

/** STAR 詳細の表示用データ（route loader が RPC レスポンスから整形して渡す）。 */
export type StarDetailData = {
  id: string;
  title: string;
  state: StarState;
  /** 保存済みの値。未記入の項目は空文字。 */
  values: { situation: string; task: string; action: string; result: string; notes: string };
  tagIds: string[];
  projectId: string;
  projectName: string;
  /** 所属プロジェクトが進行中か（終了日が未設定）。 */
  projectActive: boolean;
  createdAt: string;
};

/** STAR 詳細。S/T/A/R・タグ・作業ログを 1 画面で編集する。Project は作成後に変えられない。 */
export function StarDetail({ star, tags }: { star: StarDetailData; tags: IntakeTag[] }) {
  const lastResult = useActionData<SubmissionResult | undefined>();
  const navigation = useNavigation();
  // 削除の結果を編集フォームの lastResult と分けるため、削除は fetcher で送る。
  const deleteFetcher = useFetcher<SubmissionResult>();
  const notesRef = useRef<HTMLTextAreaElement>(null);

  const [form, fields] = useForm({
    lastResult,
    constraint: getZodConstraint(starEditFormSchema),
    defaultValue: star.values,
    shouldValidate: "onSubmit",
    shouldRevalidate: "onInput",
    onValidate: ({ formData }) => parseWithZod(formData, { schema: starEditFormSchema }),
  });

  const submitting = navigation.state === "submitting";

  const appendNote = () => {
    const el = notesRef.current;
    if (!el) return;
    el.value = appendNoteLine(el.value, new Date());
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <BackLink
          fallback="/stars"
          className="text-muted-foreground hover:text-foreground -my-1 inline-flex items-center gap-1 py-1 text-xs"
        >
          <ChevronLeft className="size-3.5" />
          STAR 一覧
        </BackLink>
        <h1 className="mt-2 text-xl font-bold">{star.title}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <StarStateBadge state={star.state} />
          <ProjectBadge id={star.projectId} name={star.projectName} active={star.projectActive} />
          <span className="text-muted-foreground text-xs">{toLocalDay(star.createdAt)} に作成</span>
        </div>
      </div>

      <Form
        method="post"
        encType="application/x-www-form-urlencoded"
        {...getFormProps(form)}
        className="flex flex-col gap-4"
      >
        <input type="hidden" name="intent" value="edit" />

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {STAR_KEYS.map((key) => {
            const { letter, label, hint } = STAR_FIELD_LABELS[key];
            return (
              <div key={key} className="glass flex flex-col gap-2 p-4">
                <div className="flex items-baseline gap-2">
                  <span aria-hidden="true" className="text-open text-lg leading-none">
                    {letter}
                  </span>
                  <label htmlFor={fields[key].id} className="text-sm font-medium">
                    {label}
                  </label>
                </div>
                <Textarea
                  {...getTextareaProps(fields[key])}
                  rows={3}
                  placeholder={hint}
                  className="resize-y"
                />
              </div>
            );
          })}
        </div>

        <TagField tags={tags} formStatus={form.status} initialSelected={star.tagIds} />

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={fields.notes.id} className="text-sm font-medium">
              作業ログ
            </label>
            <Button type="button" variant="outline" size="sm" onClick={appendNote}>
              <Plus />
              追記
            </Button>
          </div>
          <Textarea
            {...getTextareaProps(fields.notes)}
            ref={notesRef}
            rows={5}
            placeholder="解決までの試行錯誤を書き残す（経歴書には出ません）"
            className="resize-y font-mono text-sm"
          />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3">
          {form.errors && (
            <p className="text-destructive mr-auto w-full text-sm sm:w-auto">{form.errors[0]}</p>
          )}
          <Button asChild variant="ghost" type="button">
            <BackLink fallback="/stars">キャンセル</BackLink>
          </Button>
          <Button type="submit" disabled={submitting}>
            保存
          </Button>
        </div>
      </Form>

      <div className="border-t pt-6">
        <deleteFetcher.Form
          method="post"
          encType="application/x-www-form-urlencoded"
          onSubmit={(e) => {
            if (!confirm("この STAR を削除しますか？作業ログも一緒に削除されます。")) {
              e.preventDefault();
            }
          }}
          className="flex flex-wrap items-center gap-3"
        >
          <input type="hidden" name="intent" value="delete" />
          <Button type="submit" variant="destructive" disabled={deleteFetcher.state !== "idle"}>
            STAR を削除
          </Button>
          {deleteFetcher.data?.error?.[""] && (
            <p className="text-destructive text-sm">{deleteFetcher.data.error[""][0]}</p>
          )}
        </deleteFetcher.Form>
      </div>
    </div>
  );
}
