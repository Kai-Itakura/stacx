import { describe, expect, it } from "vitest";
import { countByFilter, matchesFilter, parseStarFilter } from "./filter";

describe("parseStarFilter", () => {
  it("未解決・完成はそのまま受け取る", () => {
    expect(parseStarFilter("unresolved")).toBe("unresolved");
    expect(parseStarFilter("complete")).toBe("complete");
  });

  it("未指定や知らない値は「すべて」にする", () => {
    expect(parseStarFilter(null)).toBe("all");
    expect(parseStarFilter("in_progress")).toBe("all");
  });
});

describe("matchesFilter", () => {
  it("「すべて」はどの状態も含む", () => {
    expect(matchesFilter("missing_context", "all")).toBe(true);
  });

  it("「未解決」は未解決の問題だけで、解決中は含まない", () => {
    expect(matchesFilter("unresolved", "unresolved")).toBe(true);
    expect(matchesFilter("in_progress", "unresolved")).toBe(false);
  });

  it("「完成」は完成だけ", () => {
    expect(matchesFilter("complete", "complete")).toBe(true);
    expect(matchesFilter("in_progress", "complete")).toBe(false);
  });
});

describe("countByFilter", () => {
  it("切り替えごとの件数を数える", () => {
    expect(countByFilter(["unresolved", "complete", "in_progress", "unresolved"])).toEqual({
      all: 4,
      unresolved: 2,
      complete: 1,
    });
  });
});
