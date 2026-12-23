import "@testing-library/jest-dom/vitest";
import { parseWithZod } from "@conform-to/zod/v4";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRoutesStub } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { StarDetail, type StarDetailData } from "./star-detail";

const star: StarDetailData = {
  id: "s1",
  title: "本番の p99 が 800ms に悪化",
  state: "unresolved",
  values: {
    situation: "本番の p99 が 800ms に悪化",
    task: "SLO の 500ms 以下に戻す",
    action: "",
    result: "",
    notes: "09/08 09:12 アラート発報",
  },
  tagIds: ["t1"],
  projectId: "p1",
  projectName: "StacX",
  projectActive: true,
  createdAt: "2026-09-08T09:00:00.000Z",
};

const tags = [
  { id: "t1", name: "トラブル" },
  { id: "t2", name: "学び" },
];

function renderDetail(action?: (fd: FormData) => unknown) {
  const Stub = createRoutesStub([
    {
      path: "/stars/:id",
      Component: () => <StarDetail star={star} tags={tags} />,
      action: async ({ request }: { request: Request }) => {
        const result = action?.(await request.formData());
        return result ?? null;
      },
    },
    { path: "/resources/tags/create", action: () => null },
  ]);
  render(<Stub initialEntries={["/stars/s1"]} />);
}

afterEach(() => vi.unstubAllGlobals());

describe("StarDetail", () => {
  it("見出し・状態・プロジェクトと、保存済みの 4 項目と作業ログを出す", async () => {
    renderDetail();
    expect(
      await screen.findByRole("heading", { name: "本番の p99 が 800ms に悪化" }),
    ).toBeInTheDocument();
    expect(screen.getByText("未解決")).toBeInTheDocument();
    expect(screen.getByText("StacX")).toBeInTheDocument();
    expect(screen.getByLabelText("Task（課題）")).toHaveValue("SLO の 500ms 以下に戻す");
    expect(screen.getByLabelText("作業ログ")).toHaveValue("09/08 09:12 アラート発報");
  });

  it("プロジェクトは変更できない（選択欄を出さない）", async () => {
    renderDetail();
    await screen.findByRole("heading", { name: "本番の p99 が 800ms に悪化" });
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("「追記」で作業ログの末尾に時刻で始まる行を足す", async () => {
    const user = userEvent.setup();
    renderDetail();

    await user.click(await screen.findByRole("button", { name: "追記" }));

    const notes = screen.getByLabelText<HTMLTextAreaElement>("作業ログ");
    expect(notes.value).toMatch(/^09\/08 09:12 アラート発報\n\d{2}\/\d{2} \d{2}:\d{2} $/);
  });

  it("S/T/A/R をすべて空にすると保存せずにエラーを出す", async () => {
    const user = userEvent.setup();
    const submitted = vi.fn();
    renderDetail(submitted);

    await user.clear(await screen.findByLabelText("Situation（状況）"));
    await user.clear(screen.getByLabelText("Task（課題）"));
    await user.click(screen.getByRole("button", { name: "保存" }));

    expect(
      await screen.findByText("S/T/A/R のいずれか 1 つは入力してください"),
    ).toBeInTheDocument();
    expect(submitted).not.toHaveBeenCalled();
  });

  it("保存すると intent=edit で 4 項目・作業ログ・選択中のタグを送る", async () => {
    const user = userEvent.setup();
    const submitted = vi.fn();
    renderDetail(submitted);

    await user.type(await screen.findByLabelText("Action（行動）"), "インデックスを追加");
    await user.click(screen.getByRole("button", { name: "保存" }));

    await vi.waitFor(() => expect(submitted).toHaveBeenCalled());
    const fd: FormData = submitted.mock.calls[0][0];
    expect(fd.get("intent")).toBe("edit");
    expect(fd.get("action")).toBe("インデックスを追加");
    expect(fd.get("notes")).toBe("09/08 09:12 アラート発報");
    expect(fd.getAll("tagIds")).toEqual(["t1"]);
  });

  it("削除は確認に同意したときだけ intent=delete を送る", async () => {
    const user = userEvent.setup();
    const submitted = vi.fn();
    vi.stubGlobal(
      "confirm",
      vi.fn(() => false),
    );
    renderDetail(submitted);

    await user.click(await screen.findByRole("button", { name: "STAR を削除" }));
    expect(submitted).not.toHaveBeenCalled();

    vi.stubGlobal(
      "confirm",
      vi.fn(() => true),
    );
    await user.click(screen.getByRole("button", { name: "STAR を削除" }));
    await vi.waitFor(() => expect(submitted).toHaveBeenCalled());
    expect(submitted.mock.calls[0][0].get("intent")).toBe("delete");
  });

  // 削除の結果を編集フォームと共有すると、削除のエラーが保存ボタンの横に出て、編集の失敗に見える。
  it("削除に失敗したら、エラーは削除ボタンの側に出し、編集中の入力は残す", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "confirm",
      vi.fn(() => true),
    );
    // 実際の action と同じく、削除のフォームの値から作った reply を返す。
    renderDetail((fd) =>
      fd.get("intent") === "delete"
        ? parseWithZod(fd, { schema: z.object({ intent: z.literal("delete") }) }).reply({
            formErrors: ["STAR の削除に失敗しました"],
          })
        : null,
    );

    await user.type(await screen.findByLabelText("Action（行動）"), "インデックスを追加");
    await user.click(screen.getByRole("button", { name: "STAR を削除" }));

    const deleteForm = screen.getByRole("button", { name: "STAR を削除" }).closest("form");
    expect(
      await within(deleteForm as HTMLFormElement).findByText("STAR の削除に失敗しました"),
    ).toBeInTheDocument();
    expect(screen.getAllByText("STAR の削除に失敗しました")).toHaveLength(1);
    expect(screen.getByLabelText("Action（行動）")).toHaveValue("インデックスを追加");
    expect(screen.getByLabelText("Task（課題）")).toHaveValue("SLO の 500ms 以下に戻す");
  });
});
