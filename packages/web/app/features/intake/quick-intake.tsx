import { getFormProps, getTextareaProps, useForm } from "@conform-to/react";
import { getZodConstraint, parseWithZod } from "@conform-to/zod/v4";
import { ChevronDown, CornerDownLeft } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useFetcher } from "react-router";
import { Button } from "~/components/ui/button";
import { Textarea } from "~/components/ui/textarea";
import { STAR_FIELD_LABELS, starCreateFormSchema } from "~/features/stars/schema";
import type { action } from "~/resources/create-star";
import { IntakeChips } from "./intake-chips";
import type { IntakeProject, IntakeTag } from "./schema";

/** 入力時のヒント（US-03）。後で経歴書に使える形で書くための視点を思い出させる。 */
const HINTS = [
  "数値で表せる成果はある？（例: LCP 2.5s → 1.2s）",
  "なぜその技術を選んだ？",
  "チームへの貢献はあった？",
] as const;

const DETAIL_KEYS = ["task", "action", "result"] as const;

type QuickIntakeProps = {
  projects: IntakeProject[];
  tags: IntakeTag[];
};

/** 画面 1 の Composer。既定は Situation の 1 欄で、「詳しく書く」で T/A/R を開く。 */
export function QuickIntake({ projects, tags }: QuickIntakeProps) {
  const starFetcher = useFetcher<typeof action>();
  const formRef = useRef<HTMLFormElement>(null);
  const situationRef = useRef<HTMLTextAreaElement>(null);

  const defaultProjectId = (projects.find((p) => p.endDate === null) ?? projects[0]).id;
  const [projectId, setProjectId] = useState(defaultProjectId);
  const [selectedTagIds, setSelectedTagIds] = useState<Set<string>>(() => new Set());
  const [expanded, setExpanded] = useState(false);

  const [form, fields] = useForm({
    lastResult: starFetcher.data,
    constraint: getZodConstraint(starCreateFormSchema),
    shouldValidate: "onSubmit",
    shouldRevalidate: "onInput",
    onValidate: ({ formData }) => parseWithZod(formData, { schema: starCreateFormSchema }),
  });

  const toggleTag = useCallback((id: string) => {
    setSelectedTagIds((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }, []);

  /** 新しい Set を返すと effect の再実行と再レンダーが連鎖するため、選択済みなら prev を返す。 */
  const selectTag = useCallback((id: string) => {
    setSelectedTagIds((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
  }, []);

  const onTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      formRef.current?.requestSubmit();
    }
  };

  /**
   * 入力量に合わせて高さを伸ばす。auto を挟まないと行を減らしても scrollHeight が縮まない。
   * 基底 Textarea の field-sizing-content は Firefox が未対応のため、JS 側でも持つ。
   */
  const autoGrow = useCallback(() => {
    const el = situationRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, []);

  // submission.reply({ resetForm: true }) は status を持たず { initialValue: null } を返す。
  useEffect(() => {
    if (starFetcher.data?.initialValue === null) {
      setSelectedTagIds(new Set());
      setExpanded(false);
      // Conform のリセットは 1 レンダー後なので、ここで採寸すると保存前の本文を測ってしまう。
      if (situationRef.current) situationRef.current.style.height = "";
      situationRef.current?.focus();
    }
  }, [starFetcher.data]);

  const invalid = Boolean(form.errors);

  return (
    <starFetcher.Form
      ref={formRef}
      method="post"
      action="/resources/stars/create"
      encType="application/x-www-form-urlencoded"
      {...getFormProps(form)}
      className="flex flex-col gap-2"
    >
      <ul className="text-muted-foreground list-inside list-disc space-y-0.5 px-1 text-xs">
        {HINTS.map((h) => (
          <li key={h}>{h}</li>
        ))}
      </ul>

      <IntakeChips
        projects={projects}
        tags={tags}
        projectId={projectId}
        onProjectChange={setProjectId}
        selectedTagIds={selectedTagIds}
        onToggleTag={toggleTag}
        onSelectTag={selectTag}
      />

      {/* 枠が二重にならないよう、枠線・リング・エラー表示は外側だけが持つ。 */}
      <div
        className={`well flex items-end gap-2 rounded-2xl py-1.5 pr-1.5 pl-3 transition-colors focus-within:ring-3 ${
          invalid
            ? "border-destructive focus-within:border-destructive focus-within:ring-destructive/20"
            : "focus-within:border-ring focus-within:ring-ring/50"
        }`}
      >
        <Textarea
          {...getTextareaProps(fields.situation)}
          ref={situationRef}
          autoFocus
          aria-label={STAR_FIELD_LABELS.situation.label}
          placeholder="いま起きていること・困っていることを書く…"
          onKeyDown={onTextareaKeyDown}
          onInput={autoGrow}
          className="max-h-40 min-h-0 flex-1 resize-none rounded-none border-0 bg-transparent px-0 py-1.5 text-base shadow-none focus-visible:border-0 focus-visible:ring-0 aria-invalid:border-0 aria-invalid:ring-0 dark:bg-transparent"
        />
        <Button
          type="submit"
          size="icon"
          aria-label="保存"
          title="⌘/Ctrl + Enter で保存"
          className="size-9 shrink-0 rounded-xl"
        >
          <CornerDownLeft />
        </Button>
      </div>

      {/* 閉じても入力を残して送信に含めるため、アンマウントせず hidden で隠す。 */}
      <div hidden={!expanded} className="flex flex-col gap-2">
        {DETAIL_KEYS.map((key) => {
          const { letter, label, hint } = STAR_FIELD_LABELS[key];
          return (
            <div key={key} className="flex flex-col gap-1 px-1">
              <div className="flex items-baseline gap-1.5 text-xs">
                <span aria-hidden="true" className="text-open">
                  {letter}
                </span>
                <label htmlFor={fields[key].id} className="text-muted-foreground">
                  {label}
                </label>
              </div>
              <Textarea
                {...getTextareaProps(fields[key])}
                rows={2}
                placeholder={hint}
                onKeyDown={onTextareaKeyDown}
                className="max-h-32 resize-none text-base"
              />
            </div>
          );
        })}
      </div>

      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 self-start px-1 py-1 text-xs"
      >
        <ChevronDown className={`size-3.5 transition-transform ${expanded ? "rotate-180" : ""}`} />
        詳しく書く
      </button>

      {form.errors && <p className="text-destructive px-3 text-sm">{form.errors[0]}</p>}
    </starFetcher.Form>
  );
}
