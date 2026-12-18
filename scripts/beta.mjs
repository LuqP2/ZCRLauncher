import postgres from "postgres";

const [operation, ...args] = process.argv.slice(2);
if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL in .env.local.");
const db = postgres(process.env.DATABASE_URL, { max: 1, prepare: false });
try {
  if (["invite", "convite"].includes(operation) && args.length && args.every((id) => /^\d{17}$/.test(id))) {
    const inviteRows = args.map((steam_id) => ({ steam_id }));
    const added = await db`insert into beta_invites ${db(inviteRows)} on conflict do nothing returning steam_id`;
    console.log(`Invites added: ${added.length}`);
  } else if (["report", "relatorio"].includes(operation) && args.length === 1 && /^\d{4}-\d{2}-\d{2}$/.test(args[0])) {
    const day = args[0];
    const [metrics] = await db`
      with eligible as (
        select id from players where exists (select 1 from beta_invites i where i.steam_id = players.id)
      ),
      interactions as (
        select r.player_id from reactions r join activities a on a.id = r.activity_id
        where r.player_id <> a.player_id and r.created_at >= ${day}::date::timestamp at time zone 'America/Sao_Paulo'
        union
        select c.player_id from comments c join activities a on a.id = c.activity_id
        where c.player_id <> a.player_id and c.created_at >= ${day}::date::timestamp at time zone 'America/Sao_Paulo'
      )
      select
        (select count(*)::int from beta_invites) "Invited accounts",
        (select count(*)::int from eligible) "Signed in with Steam",
        (select count(distinct a.player_id)::int from activities a join eligible e on e.id = a.player_id
          where a.occurred_at >= ${day}::date::timestamp at time zone 'America/Sao_Paulo') "Players who generated activity",
        (select count(*)::int from (
          select v.player_id from visits v join eligible e on e.id = v.player_id
          where v.visit_day >= ${day}::date group by v.player_id having count(*) >= 2
        ) returned) "Players who opened the feed on multiple days",
        (select count(*)::int from interactions i join eligible e on e.id = i.player_id) "Players who interacted with another account"
    `;
    console.table(metrics);
  } else {
    throw new Error("Usage: npm run beta -- invite <SteamID64...> | report <YYYY-MM-DD>");
  }
} finally {
  await db.end();
}
