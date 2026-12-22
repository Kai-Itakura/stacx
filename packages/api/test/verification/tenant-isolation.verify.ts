import { describe, expect, it } from "vitest";
import * as memoModule from "../../src/memo/memo";
import { createMemo, deleteMemo, getMemo, listMemos, updateMemo } from "../../src/memo/memo";
import { createMemoSchema, updateMemoSchema } from "../../src/memo/request-schema";
import * as projectModule from "../../src/project/project";
import {
  createProject,
  deleteProject,
  getProject,
  listProjects,
  updateProject,
} from "../../src/project/project";
import { createProjectSchema, updateProjectSchema } from "../../src/project/request-schema";
import { upsertStarSchema } from "../../src/star/request-schema";
import * as starModule from "../../src/star/star";
import { getStarLog, upsertStarLog } from "../../src/star/star";
import { createTagSchema, updateTagSchema } from "../../src/tag/request-schema";
import * as tagModule from "../../src/tag/tag";
import { createTag, deleteTag, listTags, updateTag } from "../../src/tag/tag";
import {
  buildWorld,
  db,
  diffSnapshots,
  secretsOf,
  snapshotTenant,
  type Tenant,
  type World,
} from "./world";

/**
 * 検証する性質:
 *   ある User の操作が、他の User が持つ行を読むことも変えることもない。
 *
 * 破れたときの害: 他人の 1 分メモ・STAR・案件名（職務経歴の素材）が読まれる、
 * または消される。
 *
 * 走査する範囲（この範囲については網羅的、外側は未検証）:
 *   - テナント 2 件、各テーブル 1 行ずつの世界
 *   - 4 ドメイン（project / tag / memo / star）の公開関数すべて
 *   - 各関数が受け取れる ID スロットそれぞれに victim / attacker の ID を入れた全組み合わせ
 *   - 1 リクエストずつの逐次実行（同時実行は範囲外）
 */

/** ID スロットに入れる候補。owner が "victim" なら攻撃入力。 */
type Choice<T> = { owner: "victim" | "attacker"; value: T };

const of = <T>(owner: "victim" | "attacker", value: T): Choice<T> => ({ owner, value });

type Case = {
  /** 対象関数名。網羅ガードが公開関数一覧と突き合わせる。 */
  op: string;
  /** スロットごとの候補。全組み合わせを総当たりする。 */
  slots: Choice<unknown>[][];
  /** 選ばれた引数で関数を呼ぶ。 */
  call: (actor: string, args: unknown[]) => Promise<unknown>;
  /** victim の ID を 1 つでも含むとき、戻り値が「拒否」であること。 */
  denied: (result: unknown) => boolean;
};

const notFoundResult = (r: unknown) => r === null || r === false;
const deniedReason =
  (...reasons: string[]) =>
  (r: unknown) =>
    typeof r === "object" &&
    r !== null &&
    "ok" in r &&
    r.ok === false &&
    reasons.includes((r as unknown as { reason: string }).reason);

function buildCases(w: World): Case[] {
  const v = w.victim;
  const a = w.attacker;
  const projectIds = [of("victim", v.projectId), of("attacker", a.projectId)];
  const tagIds = [of("victim", v.tagId), of("attacker", a.tagId)];
  const memoIds = [of("victim", v.memoId), of("attacker", a.memoId)];

  return [
    // --- 自分の行しか作らない ---
    {
      op: "createProject",
      slots: [],
      call: (actor) =>
        createProject(
          db,
          actor,
          createProjectSchema.parse({ name: "新規", startDate: "2026-01-01" }),
        ),
      denied: () => false,
    },
    {
      op: "createTag",
      slots: [],
      call: (actor) => createTag(db, actor, createTagSchema.parse({ name: "新規タグ" })),
      denied: () => false,
    },
    // --- 一覧は自分の行だけを返す（戻り値の秘密スキャンで検証） ---
    {
      op: "listProjects",
      slots: [],
      call: (actor) => listProjects(db, actor),
      denied: () => false,
    },
    { op: "listTags", slots: [], call: (actor) => listTags(db, actor), denied: () => false },
    {
      op: "listMemos",
      slots: [projectIds],
      call: (actor, [projectId]) => listMemos(db, actor, { projectId: projectId as string }),
      denied: (r) => Array.isArray(r) && r.length === 0,
    },
    // --- 単体取得・更新・削除 ---
    {
      op: "getProject",
      slots: [projectIds],
      call: (actor, [id]) => getProject(db, actor, id as string),
      denied: notFoundResult,
    },
    {
      op: "updateProject",
      slots: [projectIds],
      call: (actor, [id]) =>
        updateProject(db, actor, id as string, updateProjectSchema.parse({ name: "改名" })),
      denied: notFoundResult,
    },
    {
      op: "deleteProject",
      slots: [projectIds],
      call: (actor, [id]) => deleteProject(db, actor, id as string),
      denied: notFoundResult,
    },
    {
      op: "updateTag",
      slots: [tagIds],
      call: (actor, [id]) =>
        updateTag(db, actor, id as string, updateTagSchema.parse({ name: "改名タグ" })),
      denied: deniedReason("not_found"),
    },
    {
      op: "deleteTag",
      slots: [tagIds],
      call: (actor, [id]) => deleteTag(db, actor, id as string),
      denied: notFoundResult,
    },
    {
      op: "getMemo",
      slots: [memoIds],
      call: (actor, [id]) => getMemo(db, actor, id as string),
      denied: notFoundResult,
    },
    {
      op: "deleteMemo",
      slots: [memoIds],
      call: (actor, [id]) => deleteMemo(db, actor, id as string),
      denied: notFoundResult,
    },
    // --- 他人の ID を入力に混ぜられる関数 ---
    {
      op: "createMemo",
      slots: [projectIds, tagIds],
      call: (actor, [projectId, tagId]) =>
        createMemo(db, actor, createMemoSchema.parse({ body: "本文", projectId, tagIds: [tagId] })),
      denied: deniedReason("project_not_found", "tag_not_found"),
    },
    {
      op: "updateMemo",
      slots: [
        memoIds,
        [of("attacker", undefined), ...projectIds],
        [of("attacker", undefined), ...tagIds.map((t) => of(t.owner, [t.value]))],
      ],
      call: (actor, [id, projectId, ids]) =>
        updateMemo(
          db,
          actor,
          id as string,
          updateMemoSchema.parse({ body: "更新", projectId, tagIds: ids }),
        ),
      denied: deniedReason("not_found", "project_not_found", "tag_not_found"),
    },
    {
      op: "getStarLog",
      slots: [memoIds],
      call: (actor, [memoId]) => getStarLog(db, actor, memoId as string),
      denied: deniedReason("memo_not_found"),
    },
    {
      op: "upsertStarLog",
      slots: [memoIds],
      call: (actor, [memoId]) =>
        upsertStarLog(
          db,
          actor,
          memoId as string,
          upsertStarSchema.parse({
            situation: "上書き",
            task: "上書き",
            action: "上書き",
            result: "上書き",
            status: "complete",
          }),
        ),
      denied: deniedReason("memo_not_found"),
    },
  ];
}

/** スロット候補の直積。スロットが無い関数は 1 回だけ呼ぶ。 */
function product(slots: Choice<unknown>[][]): Choice<unknown>[][] {
  return slots.reduce<Choice<unknown>[][]>(
    (acc, slot) => acc.flatMap((row) => slot.map((choice) => [...row, choice])),
    [[]],
  );
}

/** 添字アクセスの undefined を潰す。ここが undefined になるのは表の組み立てミスだけ。 */
function required<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`${what} がケース表に無い`);
  return value;
}

const label = (combo: Choice<unknown>[]) =>
  combo.length === 0 ? "(引数なし)" : combo.map((c) => c.owner).join(" / ");

describe("テナント分離: attacker は victim の行を読めも変えもしない", () => {
  // ケース表を 1 度だけ展開して、世界を作る前に件数とラベルを確定させる。
  const plan = buildCases({
    victim: { userId: "", projectId: "", tagId: "", memoId: "", starId: "" } as Tenant,
    attacker: { userId: "", projectId: "", tagId: "", memoId: "", starId: "" } as Tenant,
  }).map((c) => ({ op: c.op, combos: product(c.slots).length }));

  for (const [index, entry] of plan.entries()) {
    describe(entry.op, () => {
      for (let comboIndex = 0; comboIndex < entry.combos; comboIndex++) {
        it(`組み合わせ ${comboIndex + 1}/${entry.combos}`, async () => {
          // 各ケースは副作用を持ちうるので、毎回まっさらな世界で走らせる。
          const world = await buildWorld();
          const target = required(buildCases(world)[index], `ケース ${index}`);
          const combo = required(product(target.slots)[comboIndex], `組み合わせ ${comboIndex}`);
          const before = await snapshotTenant(world.victim);

          const result = await target.call(
            world.attacker.userId,
            combo.map((c) => c.value),
          );

          const attacksVictim = combo.some((c) => c.owner === "victim");
          const serialized = JSON.stringify(result ?? null);

          // 1. victim の ID を含む呼び出しは拒否される
          if (attacksVictim) {
            expect(
              target.denied(result),
              `${target.op} [${label(combo)}] が拒否されなかった: ${serialized}`,
            ).toBe(true);
          }

          // 2. victim の行は 1 バイトも変わらない
          const changes = diffSnapshots(before, await snapshotTenant(world.victim));
          expect(
            changes,
            `${target.op} [${label(combo)}] が victim の行に触れた:\n  ${changes.join("\n  ")}`,
          ).toEqual([]);

          // 3. victim の秘密は戻り値に現れない
          for (const secret of secretsOf(world.victim)) {
            expect(
              serialized.includes(secret),
              `${target.op} [${label(combo)}] の戻り値が victim の "${secret}" を含む`,
            ).toBe(false);
          }
        });
      }
    });
  }
});

/**
 * 網羅ガード。ドメインモジュールに公開関数が増えてケース表に無ければ落ちる。
 * これが無いと「検証していない関数がある」ことに気づけない。
 */
describe("網羅ガード", () => {
  it("4 ドメインの公開関数がすべてケース表にある", () => {
    const exported = [projectModule, tagModule, memoModule, starModule].flatMap((m) =>
      Object.entries(m)
        .filter(([, value]) => typeof value === "function")
        .map(([name]) => name),
    );
    const covered = new Set(
      buildCases({
        victim: { userId: "", projectId: "", tagId: "", memoId: "", starId: "" } as Tenant,
        attacker: { userId: "", projectId: "", tagId: "", memoId: "", starId: "" } as Tenant,
      }).map((c) => c.op),
    );
    expect(exported.filter((name) => !covered.has(name))).toEqual([]);
  });
});
