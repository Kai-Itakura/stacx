import { parseWithZod } from "@conform-to/zod/v4";
import { describe, expect, it } from "vitest";
import {
  appendNoteLine,
  starCreateFormSchema,
  starEditFormSchema,
  starSubtitle,
  starTitle,
} from "./schema";

const form = (entries: [string, string][]) => {
  const fd = new FormData();
  for (const [k, v] of entries) fd.append(k, v);
  return fd;
};

describe("starCreateFormSchema", () => {
  it("S/T/A/R のどれか 1 つが書かれていれば通る", () => {
    const result = parseWithZod(
      form([
        ["projectId", "p1"],
        ["result", "p99 を 280ms に"],
      ]),
      {
        schema: starCreateFormSchema,
      },
    );
    expect(result.status).toBe("success");
  });

  it("S/T/A/R がすべて空白だけならフォーム全体のエラーにする", () => {
    const result = parseWithZod(
      form([
        ["projectId", "p1"],
        ["situation", "   "],
      ]),
      {
        schema: starCreateFormSchema,
      },
    );
    expect(result.status).toBe("error");
    expect(result.reply().error?.[""]).toEqual(["S/T/A/R のいずれか 1 つは入力してください"]);
  });

  it("タグを 1 つも選ばなければ空配列にする", () => {
    const result = parseWithZod(
      form([
        ["projectId", "p1"],
        ["situation", "障害"],
      ]),
      {
        schema: starCreateFormSchema,
      },
    );
    expect(result.status === "success" && result.value.tagIds).toEqual([]);
  });
});

describe("starEditFormSchema", () => {
  it("作業ログだけでは保存できない（S/T/A/R が必要）", () => {
    const result = parseWithZod(form([["notes", "09/19 14:30 調査中"]]), {
      schema: starEditFormSchema,
    });
    expect(result.status).toBe("error");
  });
});

describe("starTitle", () => {
  it("S/T/A/R のうち最初に書かれている項目の先頭行を見出しにする", () => {
    expect(
      starTitle({ situation: null, task: "SLO を守る\n詳細", action: "x", result: null }),
    ).toBe("SLO を守る");
  });

  it("空白だけの項目は飛ばす", () => {
    expect(starTitle({ situation: "  ", task: null, action: null, result: "改善した" })).toBe(
      "改善した",
    );
  });
});

describe("appendNoteLine", () => {
  const at = new Date(2026, 8, 9, 7, 5);

  it("空の作業ログには時刻の行だけを足す", () => {
    expect(appendNoteLine("", at)).toBe("09/09 07:05 ");
  });

  it("既存の作業ログの末尾に改行してから時刻の行を足す", () => {
    expect(appendNoteLine("09/08 10:00 アラート発報", at)).toBe(
      "09/08 10:00 アラート発報\n09/09 07:05 ",
    );
  });

  it("末尾がすでに改行なら改行を重ねない", () => {
    expect(appendNoteLine("09/08 10:00 調査\n", at)).toBe("09/08 10:00 調査\n09/09 07:05 ");
  });
});

describe("starSubtitle", () => {
  it("見出しにした項目の次に書かれている項目を、頭文字付きで返す", () => {
    expect(
      starSubtitle({ situation: "p99 が悪化", task: null, action: null, result: "280ms に改善" }),
    ).toEqual({ letter: "R", text: "280ms に改善" });
  });

  it("見出しの項目しか書かれていなければ null", () => {
    expect(starSubtitle({ situation: "p99 が悪化", task: " ", action: null, result: null })).toBe(
      null,
    );
  });
});
