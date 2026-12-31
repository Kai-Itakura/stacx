import "@testing-library/jest-dom/vitest";
import { render, screen, within } from "@testing-library/react";
import { createRoutesStub } from "react-router";
import { describe, expect, it } from "vitest";
import { StarFilterTabs, StarList, type StarListItem } from "./star-list";

/** プロジェクトバッジとカードが Link を含むため、router 内で描画する。 */
function renderList(stars: StarListItem[]) {
  const Stub = createRoutesStub([{ path: "/stars", Component: () => <StarList stars={stars} /> }]);
  render(<Stub initialEntries={["/stars"]} />);
}

const base: StarListItem = {
  id: "s1",
  title: "本番の p99 が 800ms に悪化",
  subtitle: { letter: "T", text: "SLO の 500ms 以下に戻す" },
  state: "unresolved",
  createdAt: "2026-09-08T09:00:00.000Z",
  projectId: "p1",
  projectName: "StacX",
  projectActive: true,
  tagNames: ["トラブル"],
};

describe("StarList", () => {
  it("空なら画面 1 へ書きに行く導線を出す", async () => {
    renderList([]);
    expect(await screen.findByText("まだ STAR がありません。")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "最初の STAR を書く" })).toHaveAttribute("href", "/");
  });

  it("見出しを STAR 詳細へのリンクにし、状態・補足・プロジェクト・タグ・作成日を出す", async () => {
    renderList([base]);
    expect(await screen.findByRole("link", { name: "本番の p99 が 800ms に悪化" })).toHaveAttribute(
      "href",
      "/stars/s1",
    );
    expect(screen.getByText("未解決")).toBeInTheDocument();
    expect(screen.getByText("T")).toBeInTheDocument();
    expect(screen.getByText("SLO の 500ms 以下に戻す")).toBeInTheDocument();
    expect(screen.getByText("StacX")).toBeInTheDocument();
    expect(screen.getByText("トラブル")).toBeInTheDocument();
    expect(screen.getByText("2026-09-08")).toBeInTheDocument();
  });

  it("渡された順にそのまま並べる", async () => {
    renderList([
      { ...base, id: "s2", title: "新しい" },
      { ...base, id: "s1", title: "古い" },
    ]);
    const items = await screen.findAllByRole("listitem");
    expect(within(items[0]).getByText("新しい")).toBeInTheDocument();
    expect(within(items[1]).getByText("古い")).toBeInTheDocument();
  });
});

describe("StarFilterTabs", () => {
  function renderTabs(current: "all" | "unresolved" | "complete") {
    const Stub = createRoutesStub([
      {
        path: "/stars",
        Component: () => (
          <StarFilterTabs current={current} counts={{ all: 12, unresolved: 2, complete: 4 }} />
        ),
      },
    ]);
    render(<Stub initialEntries={["/stars"]} />);
  }

  it("切り替えごとの件数を出し、選択中を示す", async () => {
    renderTabs("unresolved");
    const unresolved = await screen.findByRole("link", { name: /未解決/ });
    expect(unresolved).toHaveAttribute("href", "/stars?filter=unresolved");
    expect(unresolved).toHaveAttribute("aria-current", "page");
    expect(unresolved).toHaveTextContent("2");
    expect(screen.getByRole("link", { name: /すべて/ })).toHaveAttribute("href", "/stars");
    expect(screen.getByRole("link", { name: /すべて/ })).not.toHaveAttribute("aria-current");
  });
});
