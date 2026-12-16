import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "~/lib/api.server";
import { action } from "~/routes/stars.$id";

vi.mock("~/lib/auth.server", () => ({ requireUser: vi.fn() }));
vi.mock("~/lib/api.server", () => ({ apiClient: vi.fn() }));

/** apiClient().api.stars[":id"] の $put / $delete を差し替える。 */
function mockApi(res: { ok: boolean } = { ok: true }) {
  const $put = vi.fn().mockResolvedValue(res);
  const $delete = vi.fn().mockResolvedValue(res);
  vi.mocked(apiClient).mockReturnValue({
    api: { stars: { ":id": { $put, $delete } } },
  } as unknown as ReturnType<typeof apiClient>);
  return { $put, $delete };
}

const call = (fields: [string, string][]) =>
  action({
    request: new Request("http://localhost/stars/s1", {
      method: "post",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(fields).toString(),
    }),
    params: { id: "s1" },
  } as Parameters<typeof action>[0]);

describe("STAR 詳細の action", () => {
  beforeEach(() => vi.clearAllMocks());

  // PUT は S/T/A/R を 4 項目とも置き換えるので、空にした項目も空文字で送らないと消えない。
  it("intent=edit なら、空にした項目も含めて 4 項目と作業ログ・タグを送り一覧へ戻る", async () => {
    const { $put, $delete } = mockApi();

    const result = await call([
      ["intent", "edit"],
      ["situation", "p99 が悪化"],
      ["notes", "09/08 10:00 調査"],
      ["tagIds", "t1"],
    ]);

    expect($put).toHaveBeenCalledWith({
      param: { id: "s1" },
      json: {
        situation: "p99 が悪化",
        task: "",
        action: "",
        result: "",
        notes: "09/08 10:00 調査",
        tagIds: ["t1"],
      },
    });
    expect($delete).not.toHaveBeenCalled();
    expect((result as Response).headers.get("location")).toBe("/stars");
  });

  // タグの hidden input が 1 つも無いと tagIds が届かない。API は absent だと変更しないため空配列で送る。
  it("タグを全部外したら空配列を送る", async () => {
    const { $put } = mockApi();

    await call([
      ["intent", "edit"],
      ["task", "SLO を守る"],
    ]);

    expect($put.mock.calls[0]?.[0].json.tagIds).toEqual([]);
  });

  it("S/T/A/R がすべて空なら API を叩かずフォーム全体のエラーを返す", async () => {
    const { $put } = mockApi();

    const result = await call([
      ["intent", "edit"],
      ["notes", "作業ログだけ"],
    ]);

    expect($put).not.toHaveBeenCalled();
    expect(result).toMatchObject({ error: { "": ["S/T/A/R のいずれか 1 つは入力してください"] } });
  });

  it("更新 API が失敗したらフォーム全体のエラーを返す", async () => {
    mockApi({ ok: false });

    const result = await call([
      ["intent", "edit"],
      ["situation", "p99 が悪化"],
    ]);

    expect(result).toMatchObject({ error: { "": ["STAR の保存に失敗しました"] } });
  });

  it("intent=delete なら削除して一覧へ戻る", async () => {
    const { $put, $delete } = mockApi();

    const result = await call([["intent", "delete"]]);

    expect($delete).toHaveBeenCalledWith({ param: { id: "s1" } });
    expect($put).not.toHaveBeenCalled();
    expect((result as Response).headers.get("location")).toBe("/stars");
  });

  it("削除 API が失敗したらフォーム全体のエラーを返す", async () => {
    mockApi({ ok: false });

    const result = await call([["intent", "delete"]]);

    expect(result).toMatchObject({ error: { "": ["STAR の削除に失敗しました"] } });
  });
});
