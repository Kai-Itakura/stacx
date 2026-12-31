import { describe, expect, it } from "vitest";
import { excerpt } from "./excerpt";

describe("excerpt", () => {
  it("最初の非空行を返す", () => {
    expect(excerpt("本番障害の対応\nクエリ最適化と Redis 導入")).toBe("本番障害の対応");
  });

  it("先頭の空行や空白は飛ばす", () => {
    expect(excerpt("\n  \n  学び  \n続き")).toBe("学び");
  });

  it("空本文は空文字", () => {
    expect(excerpt("")).toBe("");
    expect(excerpt("   \n  ")).toBe("");
  });

  it("長い行は 100 文字で切って省略記号を付ける", () => {
    const result = excerpt("あ".repeat(150));
    expect(result).toHaveLength(101);
    expect(result.endsWith("…")).toBe(true);
  });
});
