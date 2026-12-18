import { randomUUID } from "node:crypto";
import { localDay } from "@/lib/catalog";
import { db, dbConfigured, sql, type SQL } from "@/lib/db";

export type Activity = {
  id: string;
  player_id: string;
  player_name: string;
  avatar: string | null;
  table_slug: string | null;
  kind: "session" | "achievement";
  name: string | null;
  count: number;
  occurred_at: string;
  reactions: number;
  comments: number;
  reacted: boolean;
};

export const activityVisible = sql`p.published and p.share_activity`;

export async function activities({
  viewer = null, following = false, table, player, id, before,
}: { viewer?: string | null; following?: boolean; table?: string; player?: string; id?: string; before?: string } = {}) {
  if (!dbConfigured || (following && !viewer)) return [];
  const filters: SQL[] = [activityVisible];
  if (table) filters.push(sql`a.table_slug = ${table}`);
  if (player) filters.push(sql`a.player_id = ${player}`);
  if (id) filters.push(sql`a.id = ${id}`);
  if (before) filters.push(sql`(a.occurred_at, a.id) < (select occurred_at, id from activities where id = ${before})`);
  if (following) filters.push(sql`(
    exists(select 1 from follows f where f.follower_id = ${viewer} and f.target_id = a.player_id)
    or exists(select 1 from favorites f where f.player_id = ${viewer} and f.table_slug = a.table_slug)
  )`);
  return Array.from(await db().execute<Activity>(sql`
    select a.*, p.name player_name, p.avatar,
      (select count(*)::int from reactions r where r.activity_id = a.id) reactions,
      (select count(*)::int from comments c join players cp on cp.id = c.player_id
        where c.activity_id = a.id and cp.published) comments,
      exists(select 1 from reactions r where r.activity_id = a.id and r.player_id = ${viewer}) reacted
    from activities a join players p on p.id = a.player_id
    where ${sql.join(filters, sql` and `)}
    order by a.occurred_at desc, a.id desc limit 21
  `));
}

export async function favoriteSlugs(player: string) {
  return (await db().execute<{ table_slug: string }>(sql`
    select table_slug from favorites where player_id = ${player} order by table_slug
  `)).map((row) => row.table_slug);
}

export async function setFavorite(player: string, slug: string, active: boolean) {
  await db().execute(active
    ? sql`insert into favorites (player_id, table_slug) values (${player}, ${slug}) on conflict do nothing`
    : sql`delete from favorites where player_id = ${player} and table_slug = ${slug}`);
}

export async function recordVisit(player: string) {
  await db().execute(sql`
    insert into visits (player_id, visit_day) values (${player}, ${localDay(new Date())})
    on conflict do nothing
  `);
}

export type GameSession = { id: string; tableSlug: string; startedAt: string; endedAt: string };

export async function recordGameSession(player: string, session: GameSession) {
  const { id, tableSlug, startedAt, endedAt } = session;
  return db().transaction(async (tx) => {
    const [settings] = await tx.execute<{ share_activity: boolean; published: boolean }>(
      sql`select share_activity, published from players where id = ${player} for update`,
    );
    const inserted = await tx.execute(sql`
      insert into game_sessions (player_id, id, table_slug, started_at, ended_at)
      values (${player}, ${id}, ${tableSlug}, ${startedAt}, ${endedAt})
      on conflict do nothing returning id
    `);
    if (inserted.length && settings?.published && settings.share_activity) {
      const key = `session:${tableSlug}:${localDay(new Date(startedAt))}`;
      await tx.execute(sql`
        insert into activities (id, player_id, table_slug, event_key, kind, occurred_at)
        values (${randomUUID()}, ${player}, ${tableSlug}, ${key}, 'session', ${endedAt})
        on conflict (player_id, event_key) do update set count = activities.count + 1,
          occurred_at = greatest(activities.occurred_at, excluded.occurred_at)
      `);
    }
    return inserted.length === 1;
  });
}
