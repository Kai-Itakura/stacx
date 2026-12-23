import "@testing-library/jest-dom/vitest";
import { parseWithZod } from "@conform-to/zod/v4";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRoutesStub } from "react-router";
import { describe, expect, it } from "vitest";
import { projectFormSchema } from "~/features/intake/schema";
import { starCreateFormSchema } from "~/features/stars/schema";
import type { StarListItem } from "~/features/stars/star-list";
import Home from "~/routes/home";

const TEXTAREA = /いま起きていること/;

type LoaderData = {
  user: { name: string | null; email: string | null };
  projects: { id: string; name: string; endDate: string | null }[];
  tags: { id: string; name: string }[];
  unresolved: StarListItem[];
  unresolvedCount: number;
};

const baseLoader: LoaderData = {
  user: { name: "Kai", email: "k@example.com" },
  projects: [
    { id: "p1", name: "終わったやつ", endDate: "2024-01-01T00:00:00.000Z" },
    { id: "p2", name: "進行中プロジェクト", endDate: null },
  ],
  tags: [
    { id: "t1", name: "技術チャレンジ" },
    { id: "t2", name: "チーム改善" },
  ],
  unresolved: [],
  unresolvedCount: 0,
};

const unresolvedStar: StarListItem = {
  id: "s1",
  title: "本番の p99 が 800ms に悪化",
  subtitle: { letter: "T", text: "SLO の 500ms 以下に戻す" },
  state: "unresolved",
  createdAt: "2026-09-08T09:00:00.000Z",
  projectId: "p2",
  projectName: "進行中プロジェクト",
  projectActive: true,
  tagNames: ["技術チャレンジ"],
};

/** action に届いた FormData を記録するスタブ。実 schema で検証し SubmissionResult を返す。 */
function captureAction(schema: typeof starCreateFormSchema | typeof projectFormSchema) {
  const calls: Record<string, unknown>[] = [];
  const fn = async ({ request }: { request: Request }) => {
    const fd = await request.formData();
    const submission = parseWithZod(fd, { schema });
    if (submission.status !== "success") return submission.reply();
    calls.push({ ...Object.fromEntries(fd), tagIds: fd.getAll("tagIds") });
    return submission.reply({ resetForm: true });
  };
  return { fn, calls };
}

/** タグ作成 action のスタブ。届いた JSON を記録し、新規タグ id を返す。 */
function captureTagAction() {
  const calls: unknown[] = [];
  const fn = async ({ request }: { request: Request }) => {
    calls.push(await request.json());
    return { ok: true, tagId: "t-new" };
  };
  return { fn, calls };
}

type StubAction = Parameters<typeof createRoutesStub>[0][number]["action"];

/** 画面ルート（/）に加え、各フォームの送信先となる resource route 3 つを stub する。 */
function renderHome(opts?: {
  loaderData?: Partial<LoaderData>;
  starAction?: StubAction;
  projectAction?: StubAction;
  tagAction?: StubAction;
}) {
  const Stub = createRoutesStub([
    {
      path: "/",
      // biome-ignore lint/suspicious/noExplicitAny: stub の Component 型はゆるく、実 route の型と差異がある
      Component: Home as any,
      loader: () => ({ ...baseLoader, ...opts?.loaderData }),
      HydrateFallback: () => null,
    },
    {
      path: "/resources/stars/create",
      action: opts?.starAction ?? (() => ({ ok: true })),
    },
    {
      path: "/resources/projects/create",
      action: opts?.projectAction ?? (() => ({ ok: true })),
    },
    {
      path: "/resources/tags/create",
      action: opts?.tagAction ?? (() => ({ ok: true, tagId: "t-new" })),
    },
  ]);
  render(<Stub initialEntries={["/"]} />);
}

describe("画面 1（書く）", () => {
  it("Situation の入力欄にオートフォーカスする", async () => {
    renderHome();
    expect(await screen.findByPlaceholderText(TEXTAREA)).toHaveFocus();
  });

  it("進行中（endDate=null）のプロジェクトを既定選択する", async () => {
    renderHome();
    expect(await screen.findByText("進行中プロジェクト")).toBeInTheDocument();
  });

  it("プロジェクトチップから別のプロジェクトへ切り替えられる", async () => {
    const user = userEvent.setup();
    const { fn, calls } = captureAction(starCreateFormSchema);
    renderHome({ starAction: fn });

    await user.click(await screen.findByRole("button", { name: /進行中プロジェクト/ }));
    await user.click(await screen.findByRole("menuitem", { name: /終わったやつ/ }));

    const textarea = screen.getByPlaceholderText(TEXTAREA);
    await user.type(textarea, "本文");
    fireEvent.keyDown(textarea, { key: "Enter", metaKey: true });

    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].projectId).toBe("p1");
  });

  it("Cmd+Enter で Situation と選択中プロジェクトを送信する", async () => {
    const user = userEvent.setup();
    const { fn, calls } = captureAction(starCreateFormSchema);
    renderHome({ starAction: fn });

    const textarea = await screen.findByPlaceholderText(TEXTAREA);
    await user.type(textarea, "1行目\n2行目");
    fireEvent.keyDown(textarea, { key: "Enter", metaKey: true });

    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toMatchObject({ situation: "1行目\n2行目", projectId: "p2" });
  });

  it("S/T/A/R がすべて空なら検証エラーを出して送信しない", async () => {
    const { fn, calls } = captureAction(starCreateFormSchema);
    renderHome({ starAction: fn });

    const textarea = await screen.findByPlaceholderText(TEXTAREA);
    fireEvent.keyDown(textarea, { key: "Enter", metaKey: true });

    expect(
      await screen.findByText("S/T/A/R のいずれか 1 つは入力してください"),
    ).toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });

  it("タグを選ぶとチップに出て tagIds に含めて送信する", async () => {
    const user = userEvent.setup();
    const { fn, calls } = captureAction(starCreateFormSchema);
    renderHome({ starAction: fn });

    await user.click(await screen.findByRole("button", { name: "タグを追加" }));
    await user.click(await screen.findByRole("menuitem", { name: "技術チャレンジ" }));
    expect(screen.getByRole("button", { name: "技術チャレンジ を外す" })).toBeInTheDocument();

    const textarea = screen.getByPlaceholderText(TEXTAREA);
    await user.type(textarea, "本文");
    fireEvent.keyDown(textarea, { key: "Enter", metaKey: true });

    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].tagIds).toEqual(["t1"]);
  });

  it("保存のたびにタグ選択がリセットされる（2 回目以降も）", async () => {
    const user = userEvent.setup();
    const { fn, calls } = captureAction(starCreateFormSchema);
    renderHome({ starAction: fn });

    const selectTagAndSave = async (body: string) => {
      await user.click(await screen.findByRole("button", { name: "タグを追加" }));
      await user.click(await screen.findByRole("menuitem", { name: "技術チャレンジ" }));
      const textarea = screen.getByPlaceholderText(TEXTAREA);
      await user.type(textarea, body);
      fireEvent.keyDown(textarea, { key: "Enter", metaKey: true });
    };

    await selectTagAndSave("1 本目");
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "技術チャレンジ を外す" }),
      ).not.toBeInTheDocument(),
    );

    await selectTagAndSave("2 本目");
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "技術チャレンジ を外す" }),
      ).not.toBeInTheDocument(),
    );

    expect(calls).toHaveLength(2);
    expect(calls[1].tagIds).toEqual(["t1"]);
  });

  // jsdom は採寸しない（scrollHeight が常に 0）ため、px ではなくインライン height を見る。
  it("保存すると入力欄の高さ指定が外れる", async () => {
    const user = userEvent.setup();
    const { fn } = captureAction(starCreateFormSchema);
    renderHome({ starAction: fn });

    const textarea = await screen.findByPlaceholderText(TEXTAREA);
    await user.type(textarea, "1 行目\n2 行目\n3 行目");
    expect(textarea.style.height).not.toBe("");

    fireEvent.keyDown(textarea, { key: "Enter", metaKey: true });

    await waitFor(() => expect(textarea.style.height).toBe(""));
  });

  it("チップの × でタグを外せる", async () => {
    const user = userEvent.setup();
    renderHome({});

    await user.click(await screen.findByRole("button", { name: "タグを追加" }));
    await user.click(await screen.findByRole("menuitem", { name: "技術チャレンジ" }));
    await user.click(screen.getByRole("button", { name: "技術チャレンジ を外す" }));

    expect(screen.queryByRole("button", { name: "技術チャレンジ を外す" })).not.toBeInTheDocument();
  });

  it("Situation だけで保存すると、未解決の問題として上に出る（保存できた合図になる）", async () => {
    const user = userEvent.setup();
    // loader 再検証で新しい STAR が降ってくる状況を再現する。
    const stored: StarListItem[] = [];
    const Stub = createRoutesStub([
      {
        path: "/",
        // biome-ignore lint/suspicious/noExplicitAny: stub の Component 型は実 route と差異がある
        Component: Home as any,
        loader: () => ({ ...baseLoader, unresolved: [...stored], unresolvedCount: stored.length }),
        HydrateFallback: () => null,
      },
      {
        path: "/resources/stars/create",
        action: async ({ request }: { request: Request }) => {
          const fd = await request.formData();
          stored.unshift({ ...unresolvedStar, id: "s-new", title: String(fd.get("situation")) });
          return { status: "success" };
        },
      },
      { path: "/resources/tags/create", action: () => ({ ok: true, tagId: "t-new" }) },
    ]);
    render(<Stub initialEntries={["/"]} />);

    expect(await screen.findByText(/未解決の問題はありません/)).toBeInTheDocument();

    const textarea = await screen.findByPlaceholderText(TEXTAREA);
    await user.type(textarea, "本番の p99 が悪化");
    fireEvent.keyDown(textarea, { key: "Enter", metaKey: true });

    expect(await screen.findByRole("link", { name: "本番の p99 が悪化" })).toHaveAttribute(
      "href",
      "/stars/s-new",
    );
  });

  it("選択中のタグは塗りで表示する", async () => {
    const user = userEvent.setup();
    renderHome({});

    await user.click(await screen.findByRole("button", { name: "タグを追加" }));
    await user.click(await screen.findByRole("menuitem", { name: "技術チャレンジ" }));

    // 色はタグ名から決めない。選択済みであることは塗りで示す。
    const chip = screen.getByRole("button", { name: "技術チャレンジ を外す" }).parentElement;
    expect(chip?.className).toContain("bg-secondary");
    expect(chip?.className).toContain("border-transparent");
  });

  it("新規タグを作成すると自動選択され、送信に含まれる", async () => {
    const user = userEvent.setup();
    const { fn, calls } = captureAction(starCreateFormSchema);
    renderHome({ starAction: fn });

    const textarea = await screen.findByPlaceholderText(TEXTAREA);
    await user.type(textarea, "本文");
    await user.click(screen.getByRole("button", { name: "タグを追加" }));
    await user.type(await screen.findByPlaceholderText("新規タグを追加"), "新タグ{Enter}");

    await waitFor(() => expect(screen.getByPlaceholderText("新規タグを追加")).toHaveValue(""));

    fireEvent.keyDown(textarea, { key: "Enter", metaKey: true });
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].tagIds).toContain("t-new");
  });

  it("タグ名が空で追加すると検証エラーを出し、作成リクエストを送らない", async () => {
    const user = userEvent.setup();
    const { fn, calls } = captureTagAction();
    renderHome({ tagAction: fn });

    await user.click(await screen.findByRole("button", { name: "タグを追加" }));
    await user.type(await screen.findByPlaceholderText("新規タグを追加"), "{Enter}");

    expect(await screen.findByText("タグ名を入力してください")).toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });

  it("保存に失敗したらフォームエラーを表示する", async () => {
    const user = userEvent.setup();
    renderHome({
      starAction: async ({ request }) => {
        const submission = parseWithZod(await request.formData(), { schema: starCreateFormSchema });
        if (submission.status !== "success") return submission.reply();
        return submission.reply({ formErrors: ["STAR の保存に失敗しました"] });
      },
    });

    const textarea = await screen.findByPlaceholderText(TEXTAREA);
    await user.type(textarea, "本文");
    fireEvent.keyDown(textarea, { key: "Enter", metaKey: true });

    expect(await screen.findByText("STAR の保存に失敗しました")).toBeInTheDocument();
  });

  it("既定では Situation だけを出し、「詳しく書く」で T/A/R を開く", async () => {
    const user = userEvent.setup();
    renderHome();

    const toggle = await screen.findByRole("button", { name: "詳しく書く" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByLabelText("Task（課題）")).not.toBeVisible();

    await user.click(toggle);

    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByLabelText("Task（課題）")).toBeVisible();
    expect(screen.getByLabelText("Action（行動）")).toBeVisible();
    expect(screen.getByLabelText("Result（結果）")).toBeVisible();
  });

  // 閉じたときに入力欄を外すと、書いた T/A/R が黙って消えて送信にも含まれない。
  it("「詳しく書く」を閉じても T/A/R の入力は残り、送信に含まれる", async () => {
    const user = userEvent.setup();
    const { fn, calls } = captureAction(starCreateFormSchema);
    renderHome({ starAction: fn });

    const toggle = await screen.findByRole("button", { name: "詳しく書く" });
    await user.click(toggle);
    await user.type(screen.getByLabelText("Task（課題）"), "SLO を守る");
    await user.click(toggle);
    await user.click(toggle);

    expect(screen.getByLabelText("Task（課題）")).toHaveValue("SLO を守る");

    await user.click(toggle);
    const situation = screen.getByPlaceholderText(TEXTAREA);
    fireEvent.keyDown(situation, { key: "Enter", metaKey: true });
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toMatchObject({ task: "SLO を守る" });
  });

  it("Situation が空でも Result だけ書けば保存できる", async () => {
    const user = userEvent.setup();
    const { fn, calls } = captureAction(starCreateFormSchema);
    renderHome({ starAction: fn });

    await user.click(await screen.findByRole("button", { name: "詳しく書く" }));
    const result = screen.getByLabelText("Result（結果）");
    await user.type(result, "p99 を 280ms に改善");
    fireEvent.keyDown(result, { key: "Enter", metaKey: true });

    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toMatchObject({ result: "p99 を 280ms に改善", projectId: "p2" });
  });

  it("保存すると「詳しく書く」が閉じ、Situation にフォーカスが戻る", async () => {
    const user = userEvent.setup();
    const { fn, calls } = captureAction(starCreateFormSchema);
    renderHome({ starAction: fn });

    await user.click(await screen.findByRole("button", { name: "詳しく書く" }));
    const task = screen.getByLabelText("Task（課題）");
    await user.type(task, "SLO を守る");
    fireEvent.keyDown(task, { key: "Enter", metaKey: true });

    await waitFor(() => expect(calls).toHaveLength(1));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "詳しく書く" })).toHaveAttribute(
        "aria-expanded",
        "false",
      ),
    );
    expect(screen.getByPlaceholderText(TEXTAREA)).toHaveFocus();
  });

  it("未解決の問題を並べ、詳細と一覧（未解決）へのリンクを出す", async () => {
    renderHome({ loaderData: { unresolved: [unresolvedStar], unresolvedCount: 1 } });

    expect(await screen.findByRole("link", { name: "本番の p99 が 800ms に悪化" })).toHaveAttribute(
      "href",
      "/stars/s1",
    );
    expect(screen.getByRole("link", { name: /A \/ R を書く/ })).toHaveAttribute(
      "href",
      "/stars/s1",
    );
    expect(screen.getByRole("link", { name: "すべて見る" })).toHaveAttribute(
      "href",
      "/stars?filter=unresolved",
    );
  });

  // 画面 1 には先頭の数件しか並べないが、件数は未解決の総数を出す。
  it("件数は並べた数ではなく未解決の総数を出す", async () => {
    renderHome({ loaderData: { unresolved: [unresolvedStar], unresolvedCount: 8 } });
    expect(
      await screen.findByRole("heading", { name: "いま抱えている問題 8" }),
    ).toBeInTheDocument();
  });

  it("プロジェクト 0 件なら作成フォームを出し、プロジェクト作成を送る", async () => {
    const user = userEvent.setup();
    const { fn, calls } = captureAction(projectFormSchema);
    renderHome({ loaderData: { projects: [] }, projectAction: fn });

    expect(await screen.findByText("まずはプロジェクトを作成")).toBeInTheDocument();
    await user.type(screen.getByPlaceholderText("プロジェクト名"), "新規PJ");
    await user.click(screen.getByRole("button", { name: "作成" }));

    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toMatchObject({ name: "新規PJ" });
  });

  it("プロジェクト名が空なら検証エラーを出して送信しない", async () => {
    const user = userEvent.setup();
    const { fn, calls } = captureAction(projectFormSchema);
    renderHome({ loaderData: { projects: [] }, projectAction: fn });

    await user.click(await screen.findByRole("button", { name: "作成" }));

    expect(await screen.findByText("プロジェクト名を入力してください")).toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });
});
