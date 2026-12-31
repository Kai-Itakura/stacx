import { env } from "cloudflare:test";
import { drizzle } from "drizzle-orm/d1";
import { ulid } from "ulid";
import * as schema from "../../src/db/schema";
import { projects, stars, starTags, tags, users } from "../../src/db/schema";

export const db = drizzle(env.DB, { schema });
export type Db = typeof db;

/** 検証の世界に居る 1 テナント分の行 ID。 */
export type Tenant = {
  userId: string;
  projectId: string;
  tagId: string;
  starId: string;
};

/** 検証対象の世界。victim の資産に attacker が触れられないことを調べる。 */
export type World = { victim: Tenant; attacker: Tenant };

/**
 * テナント 1 件を、全テーブルに 1 行ずつ持つ状態で作る。
 * STAR は project と tag の両方に紐づく（どの操作も対象行を持つ状態）。
 */
async function seedTenant(label: string): Promise<Tenant> {
  const now = new Date();
  const userId = ulid();
  const projectId = ulid();
  const tagId = ulid();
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
  await db.insert(stars).values({
    id: starId,
    userId,
    projectId,
    situation: `${label}-situation`,
    task: `${label}-task`,
    action: `${label}-action`,
    result: `${label}-result`,
    notes: `${label}-notes`,
    createdAt: now,
    updatedAt: now,
  });
  await db.insert(starTags).values({ starId, tagId });

  return { userId, projectId, tagId, starId };
}

/** 世界を作り直す。各ケースは独立した世界で走らせる。 */
export async function buildWorld(): Promise<World> {
  await db.delete(users);
  await db.delete(starTags);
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
      stars: { with: { starTags: true } },
      identities: true,
      sessions: true,
    },
  });
  if (!user) return { "users(missing)": `victim ${t.userId} の User 行が消えている` };

  const { projects: ps, tags: ts, stars: ss, identities, sessions, ...userRow } = user;
  put("users", t.userId, userRow);
  for (const p of ps) put("projects", p.id, p);
  for (const tag of ts) put("tags", tag.id, tag);
  for (const i of identities) put("user_identities", i.id, i);
  for (const s of sessions) put("sessions", s.id, s);
  for (const s of ss) {
    const { starTags: st, ...starRow } = s;
    put("stars", s.id, starRow);
    put("star_tags", s.id, st);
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
    t.starId,
    "victim-project",
    "victim-tag",
    "victim-situation",
    "victim-task",
    "victim-action",
    "victim-result",
    "victim-notes",
  ];
}
