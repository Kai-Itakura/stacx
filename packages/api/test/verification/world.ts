import { env } from "cloudflare:test";
import { drizzle } from "drizzle-orm/d1";
import { ulid } from "ulid";
import * as schema from "../../src/db/schema";
import { memos, memoTags, projects, starLogs, tags, users } from "../../src/db/schema";

export const db = drizzle(env.DB, { schema });
export type Db = typeof db;

/** 検証の世界に居る 1 テナント分の行 ID。 */
export type Tenant = {
  userId: string;
  projectId: string;
  tagId: string;
  memoId: string;
  starId: string;
};

/** 検証対象の世界。victim の資産に attacker が触れられないことを調べる。 */
export type World = { victim: Tenant; attacker: Tenant };

/**
 * テナント 1 件を、全テーブルに 1 行ずつ持つ状態で作る。
 * memo は project と tag の両方に紐づき、STAR ログも持つ（どの操作も対象行を持つ状態）。
 */
async function seedTenant(label: string): Promise<Tenant> {
  const now = new Date();
  const userId = ulid();
  const projectId = ulid();
  const tagId = ulid();
  const memoId = ulid();
  const starId = ulid();

  await db.insert(users).values({ id: userId, createdAt: now, updatedAt: now, lastLoginAt: now });
  await db.insert(projects).values({
    id: projectId,
    userId,
    name: `${label}-project`,
    startDate: now,
    createdAt: now,
    updatedAt: now,
  });
  await db.insert(tags).values({ id: tagId, userId, name: `${label}-tag`, createdAt: now });
  await db.insert(memos).values({
    id: memoId,
    userId,
    projectId,
    body: `${label}-body`,
    createdAt: now,
    updatedAt: now,
  });
  await db.insert(memoTags).values({ memoId, tagId });
  await db.insert(starLogs).values({
    id: starId,
    userId,
    memoId,
    situation: `${label}-situation`,
    task: `${label}-task`,
    action: `${label}-action`,
    result: `${label}-result`,
    status: "draft",
    createdAt: now,
    updatedAt: now,
  });

  return { userId, projectId, tagId, memoId, starId };
}

/** 世界を作り直す。各ケースは独立した世界で走らせる。 */
export async function buildWorld(): Promise<World> {
  await db.delete(users);
  await db.delete(memoTags);
  return { victim: await seedTenant("victim"), attacker: await seedTenant("attacker") };
}

/**
 * victim が持つ全行のスナップショット。テーブルと行 ID をキーにした平坦な表。
 * 行単位で持つので、差分をコードの言葉（どのテーブルのどの行か）で言える。
 */
export async function snapshotTenant(t: Tenant): Promise<Record<string, string>> {
  const snap: Record<string, string> = {};
  const put = (table: string, id: string, row: unknown) => {
    snap[`${table}(${id})`] = JSON.stringify(row);
  };

  const [user] = await db.query.users.findMany({
    where: (u, { eq }) => eq(u.id, t.userId),
    with: {
      projects: true,
      tags: true,
      memos: { with: { memoTags: true, starLog: true } },
      identities: true,
      sessions: true,
    },
  });
  if (!user) return { "users(missing)": `victim ${t.userId} の User 行が消えている` };

  const { projects: ps, tags: ts, memos: ms, identities, sessions, ...userRow } = user;
  put("users", t.userId, userRow);
  for (const p of ps) put("projects", p.id, p);
  for (const tag of ts) put("tags", tag.id, tag);
  for (const i of identities) put("user_identities", i.id, i);
  for (const s of sessions) put("sessions", s.id, s);
  for (const m of ms) {
    const { memoTags: mt, starLog, ...memoRow } = m;
    put("memos", m.id, memoRow);
    put("memo_tags", m.id, mt);
    if (starLog) put("star_logs", starLog.id, starLog);
  }
  return snap;
}

/** 2 つのスナップショットの差を、変わった行の名前だけで述べる。 */
export function diffSnapshots(
  before: Record<string, string>,
  after: Record<string, string>,
): string[] {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  const changes: string[] = [];
  for (const key of [...keys].sort()) {
    if (!(key in after)) changes.push(`${key} が削除された`);
    else if (!(key in before)) changes.push(`${key} が追加された`);
    else if (before[key] !== after[key]) {
      changes.push(`${key} が変更された: ${before[key]} → ${after[key]}`);
    }
  }
  return changes;
}

/** victim の秘密（ID と本文）。attacker への戻り値に 1 つでも現れたら漏洩。 */
export function secretsOf(t: Tenant): string[] {
  return [
    t.userId,
    t.projectId,
    t.tagId,
    t.memoId,
    t.starId,
    "victim-project",
    "victim-tag",
    "victim-body",
    "victim-situation",
    "victim-task",
    "victim-action",
    "victim-result",
  ];
}
