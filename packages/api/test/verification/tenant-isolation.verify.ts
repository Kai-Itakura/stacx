import { describe, expect, it } from "vitest";
import * as projectModule from "../../src/project/project";
import {
  createProject,
  deleteProject,
  getProject,
  listProjects,
  updateProject,
} from "../../src/project/project";
import { createProjectSchema, updateProjectSchema } from "../../src/project/request-schema";
import { createStarSchema, updateStarSchema } from "../../src/star/request-schema";
import * as starModule from "../../src/star/star";
import { createStar, deleteStar, getStar, listStars, updateStar } from "../../src/star/star";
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
 * 破れたときの害: 他人の STAR・案件名（職務経歴の素材）が読まれる、または消される。
 *
 * 走査する範囲（この範囲については網羅的、外側は未検証）:
 *   - テナント 2 件、各テーブル 1 行ずつの世界
 *   - 3 ドメイン（project / tag / star）の公開関数すべて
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

/** S/T/A/R は 1 項目以上の入力が要るので、書き込み系の入力はこの 4 項目を埋める。 */
const starFields = {
  situation: "上書き-S",
  task: "上書き-T",
  action: "上書き-A",
  result: "上書き-R",
};

function buildCases(w: World): Case[] {
  const v = w.victim;
  const a = w.attacker;
  const projectIds = [of("victim", v.projectId), of("attacker", a.projectId)];
  const tagIds = [of("victim", v.tagId), of("attacker", a.tagId)];
  const starIds = [of("victim", v.starId), of("attacker", a.starId)];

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
      op: "listStars",
      // 案件を指定しない一覧は別の WHERE を通るので、指定なしも候補に入れる。
      slots: [[of("attacker", undefined), ...projectIds]],
      call: (actor, [projectId]) =>
        listStars(db, actor, { projectId: projectId as string | undefined }),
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
      op: "getStar",
      slots: [starIds],
      call: (actor, [id]) => getStar(db, actor, id as string),
      denied: notFoundResult,
    },
    {
      op: "deleteStar",
      slots: [starIds],
      call: (actor, [id]) => deleteStar(db, actor, id as string),
      denied: notFoundResult,
    },
    // --- 他人の ID を入力に混ぜられる関数 ---
    {
      op: "createStar",
      slots: [projectIds, tagIds],
      call: (actor, [projectId, tagId]) =>
        createStar(
          db,
          actor,
          createStarSchema.parse({ ...starFields, projectId, tagIds: [tagId] }),
        ),
      denied: deniedReason("project_not_found", "tag_not_found"),
    },
    {
      op: "updateStar",
      slots: [starIds, [of("attacker", undefined), ...tagIds.map((t) => of(t.owner, [t.value]))]],
      call: (actor, [id, ids]) =>
        updateStar(db, actor, id as string, updateStarSchema.parse({ ...starFields, tagIds: ids })),
      denied: deniedReason("not_found", "tag_not_found"),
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

const emptyTenant = (): Tenant => ({ userId: "", projectId: "", tagId: "", starId: "" });

describe("テナント分離: attacker は victim の行を読めも変えもしない", () => {
  // ケース表を 1 度だけ展開して、世界を作る前に件数とラベルを確定させる。
  const plan = buildCases({ victim: emptyTenant(), attacker: emptyTenant() }).map((c) => ({
    op: c.op,
    combos: product(c.slots).length,
  }));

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
  it("3 ドメインの公開関数がすべてケース表にある", () => {
    const exported = [projectModule, tagModule, starModule].flatMap((m) =>
      Object.entries(m)
        .filter(([, value]) => typeof value === "function")
        .map(([name]) => name),
    );
    const covered = new Set(
      buildCases({ victim: emptyTenant(), attacker: emptyTenant() }).map((c) => c.op),
    );
    expect(exported.filter((name) => !covered.has(name))).toEqual([]);
  });
});
