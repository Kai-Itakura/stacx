import { z } from "zod";
import { excerpt } from "~/lib/excerpt";

/** API が 4 項目から導出して返す STAR の状態（`CONTEXT.md` の 完成 / 未解決の問題 / 解決中 / 背景未記入）。 */
export type StarState = "complete" | "unresolved" | "in_progress" | "missing_context";

export const STAR_KEYS = ["situation", "task", "action", "result"] as const;
export type StarKey = (typeof STAR_KEYS)[number];

export type StarFields = Record<StarKey, string | null>;

/** S/T/A/R の入力欄の見出しと問いかけ。 */
export const STAR_FIELD_LABELS: Record<StarKey, { letter: string; label: string; hint: string }> = {
  situation: { letter: "S", label: "Situation（状況）", hint: "どんな状況でしたか？" },
  task: { letter: "T", label: "Task（課題）", hint: "何を求められていましたか？" },
  action: { letter: "A", label: "Action（行動）", hint: "具体的に何をしましたか？" },
  result: { letter: "R", label: "Result（結果）", hint: "数値で表せる成果はありますか？" },
};

const isFilled = (s: string | null | undefined): boolean => (s?.trim().length ?? 0) > 0;

const starFields = {
  situation: z.string().optional(),
  task: z.string().optional(),
  action: z.string().optional(),
  result: z.string().optional(),
};

const hasAnyField = (v: Partial<Record<StarKey, string>>) => STAR_KEYS.some((k) => isFilled(v[k]));
const anyFieldRequired = { message: "S/T/A/R のいずれか 1 つは入力してください" };

/** 画面 1 の Composer の検証スキーマ（client/server 共用）。 */
export const starCreateFormSchema = z
  .object({
    ...starFields,
    projectId: z
      .string({ error: "プロジェクトを選択してください" })
      .min(1, "プロジェクトを選択してください"),
    // 未選択だと hidden input が 1 つも出ず tagIds が届かないため、空配列に倒す。
    tagIds: z.array(z.string()).default([]),
  })
  .refine(hasAnyField, anyFieldRequired);

/** STAR 詳細の編集フォームの項目。zod は refine 済みのスキーマを extend できないため、refine 前を別に持つ。 */
export const starEditFormObject = z.object({
  ...starFields,
  notes: z.string().optional(),
  // API は tagIds が absent だとタグを変更しないため、全解除を伝えられるよう空配列に倒す。
  tagIds: z.array(z.string()).default([]),
});

/** S/T/A/R のいずれか 1 つは書かれている、という STAR の不変条件をスキーマに足す。 */
export function requireAnyStarField<T extends z.ZodType<Partial<Record<StarKey, string>>>>(
  schema: T,
) {
  return schema.refine(hasAnyField, anyFieldRequired);
}

/** STAR 詳細の編集フォームの検証スキーマ（client/server 共用）。 */
export const starEditFormSchema = requireAnyStarField(starEditFormObject);

/** S/T/A/R のうち最初に書かれている項目の先頭行を、STAR の見出しにする。 */
export function starTitle(star: StarFields): string {
  const first = STAR_KEYS.map((k) => star[k]).find(isFilled);
  return first ? excerpt(first) : "";
}

/** 見出しにした項目の次に書かれている項目を、頭文字付きで返す。一覧の補足行に使う。 */
export function starSubtitle(star: StarFields): { letter: string; text: string } | null {
  const filled = STAR_KEYS.filter((k) => isFilled(star[k]));
  const next = filled[1];
  if (!next) return null;
  return { letter: STAR_FIELD_LABELS[next].letter, text: excerpt(star[next] ?? "") };
}

const pad = (n: number) => String(n).padStart(2, "0");

/** 作業ログの末尾に、ブラウザのローカル時刻（`MM/DD HH:mm`）で始まる行を足す。 */
export function appendNoteLine(notes: string, now: Date): string {
  const stamp = `${pad(now.getMonth() + 1)}/${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())} `;
  if (notes === "") return stamp;
  return notes.endsWith("\n") ? `${notes}${stamp}` : `${notes}\n${stamp}`;
}
