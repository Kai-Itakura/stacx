import { z } from "zod";

/** 空状態のプロジェクト簡易作成フォームの検証スキーマ。 */
export const projectFormSchema = z.object({
  name: z
    .string({ error: "プロジェクト名を入力してください" })
    .trim()
    .min(1, "プロジェクト名を入力してください"),
});

/** タグのインライン作成の検証スキーマ（client/server 共用）。 */
export const tagFormSchema = z.object({
  name: z.string({ error: "タグ名を入力してください" }).trim().min(1, "タグ名を入力してください"),
});

/** クイック・インテーク画面が必要とする Project / Tag の最小形（loader の結果から渡す）。 */
export type IntakeProject = { id: string; name: string; endDate: string | null };
export type IntakeTag = { id: string; name: string };
