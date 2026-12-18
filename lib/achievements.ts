import { randomUUID } from "node:crypto";
import { z } from "zod";
import { tables } from "@/lib/catalog";
import { db, sql } from "@/lib/db";
import { steamApi } from "@/lib/steam";

const schema = z.object({ playerstats: z.object({
  success: z.literal(true),
  achievements: z.array(z.object({
    apiname: z.string().min(1).max(256), name: z.string().min(1).max(256).optional(),
    achieved: z.number().int(), unlocktime: z.number().int().nonnegative().default(0),
  })),
}) });

export async function syncAchievements(player: string) {
  if (process.env.STEAM_ACHIEVEMENTS_ENABLED !== "true" || !process.env.STEAM_WEB_API_KEY) return;
  try {
    const [due] = await db().execute(sql`
      select id from players where id = ${player} and
        (achievements_checked_at is null or achievements_checked_at < now() - interval '30 minutes')
    `);
    if (!due) return;
    const result = schema.safeParse(await steamApi("/ISteamUserStats/GetPlayerAchievements/v1/", player, {
      steamid: player, appid: "444930", l: "english",
    }));
    if (!result.success) return;

    await db().transaction(async (tx) => {
      const [settings] = await tx.execute<{ achievements_checked_at: string | null; published: boolean; share_activity: boolean }>(
        sql`select achievements_checked_at, published, share_activity from players where id = ${player} for update`,
      );
      if (!settings || (settings.achievements_checked_at &&
        Date.now() - Date.parse(settings.achievements_checked_at) < 30 * 60_000)) return;
      const unlocked = result.data.playerstats.achievements.filter((achievement) => achievement.achieved === 1);
      if (unlocked.length) {
        const rows = unlocked.map((achievement) => sql`(
          ${player}, ${achievement.apiname}, ${achievement.name ?? achievement.apiname},
          ${achievement.unlocktime ? new Date(achievement.unlocktime * 1000).toISOString() : null}
        )`);
        const inserted = await tx.execute<{ steam_key: string; name: string; unlocked_at: string | null }>(sql`
          insert into achievements (player_id, steam_key, name, unlocked_at) values ${sql.join(rows, sql`, `)}
          on conflict do nothing returning steam_key, name, unlocked_at
        `);
        if (settings.achievements_checked_at && settings.published && settings.share_activity) {
          const newAchievements = inserted.filter((item) =>
            item.unlocked_at && Date.parse(item.unlocked_at) > Date.parse(settings.achievements_checked_at!) &&
            Date.parse(item.unlocked_at) <= Date.now());
          if (newAchievements.length) {
            const events = newAchievements.map((item) => {
              const table = tables.find((entry) => item.name.startsWith(`${entry.name} - `));
              return sql`(${randomUUID()}, ${player}, ${table?.slug ?? null}, ${`achievement:${item.steam_key}`},
                'achievement', ${item.name}, ${item.unlocked_at})`;
            });
            await tx.execute(sql`
              insert into activities (id, player_id, table_slug, event_key, kind, name, occurred_at)
              values ${sql.join(events, sql`, `)} on conflict do nothing
            `);
          }
        }
      }
      await tx.execute(sql`update players set achievements_checked_at = now() where id = ${player}`);
    });
  } catch {
    console.warn("Steam achievement sync failed.");
  }
}
