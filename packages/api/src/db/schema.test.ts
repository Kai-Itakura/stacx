import { is } from "drizzle-orm";
import { getTableConfig, SQLiteTable } from "drizzle-orm/sqlite-core";
import { describe, expect, it } from "vitest";
import * as schema from "./schema";

const tables = Object.values(schema as Record<string, unknown>).filter((v): v is SQLiteTable =>
  is(v, SQLiteTable),
);

/** テーブルの外部キーを「列 → 参照先テーブル.列 (onDelete)」の形で並べる。 */
function foreignKeys<T extends SQLiteTable>(table: T): string[] {
  return getTableConfig(table).foreignKeys.map((fk) => {
    const ref = fk.reference();
    const from = ref.columns.map((c) => c.name).join(",");
    const to = `${getTableConfig(ref.foreignTable).name}.${ref.foreignColumns.map((c) => c.name).join(",")}`;
    return `${from} → ${to} (${fk.onDelete})`;
  });
}

describe("外部キー", () => {
  // 削除の連鎖の頂点は users。どの外部キーも cascade でないと、親を消したときに孤児が残るか削除が失敗する。
  it("すべて ON DELETE CASCADE", () => {
    const notCascade = tables.flatMap((t) =>
      foreignKeys(t)
        .filter((fk) => !fk.endsWith("(cascade)"))
        .map((fk) => `${getTableConfig(t).name}.${fk}`),
    );
    expect(notCascade).toEqual([]);
  });

  it("STAR は所有 User と Project に従属する（Project 削除で STAR も消える）", () => {
    expect(foreignKeys(schema.stars)).toEqual([
      "user_id → users.id (cascade)",
      "project_id → projects.id (cascade)",
    ]);
  });

  it("star_tags は STAR と Tag の両方に従属する", () => {
    expect(foreignKeys(schema.starTags)).toEqual([
      "star_id → stars.id (cascade)",
      "tag_id → tags.id (cascade)",
    ]);
  });
});
