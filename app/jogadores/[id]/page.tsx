import type { CSSProperties } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, UserPlus } from "lucide-react";
import { toggleFollow } from "@/app/actions";
import { ActivityCard, Avatar, TableRows } from "@/app/ui";
import { currentPlayer, type Player } from "@/lib/auth";
import { accents, findTable, type Table } from "@/lib/catalog";
import { activities, favoriteSlugs } from "@/lib/data";
import { db, dbConfigured, sql } from "@/lib/db";
import { getLocale, translator } from "@/lib/locale";

export default async function PlayerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d{17}$/.test(id) || !dbConfigured) notFound();
  const [viewer, locale, t] = await Promise.all([currentPlayer(), getLocale(), translator()]);
  const isOwner = viewer?.id === id;
  const [player] = await db().execute<Player>(sql`
    select * from players where id = ${id} and (published or ${isOwner})
  `);
  if (!player) notFound();
  const [events, favorites, [counts], mostOpened] = await Promise.all([
    activities({ viewer: viewer?.id, player: id }),
    favoriteSlugs(id),
    db().execute<{ followers: number; following: number; sessions: number; following_viewed: boolean; achievements: number; imported: boolean }>(sql`
      select
      (select count(*)::int from follows f join players p on p.id = f.follower_id where f.target_id = ${id} and p.published) followers,
      (select count(*)::int from follows f join players p on p.id = f.target_id where f.follower_id = ${id} and p.published) following,
      (select count(*)::int from game_sessions where player_id = ${id}) sessions,
      (select count(*)::int from achievements where player_id = ${id}) achievements,
      exists(select 1 from players where id = ${id} and achievements_checked_at is not null) imported,
      exists(select 1 from follows where follower_id = ${viewer?.id ?? null} and target_id = ${id}) following_viewed
    `),
    db().execute<{ table_slug: string; count: number }>(sql`
      select table_slug, count(*)::int from game_sessions where player_id = ${id}
      group by table_slug order by count desc, table_slug limit 3
    `),
  ]);
  const path = `/jogadores/${id}`;
  const topTables = favorites.map(findTable).filter((table): table is Table => Boolean(table));
  const accent = accents[player.accent as keyof typeof accents]?.value ?? accents.vinho.value;
  return <>
    <Link className="back" href="/jogadores"><ArrowLeft size={16} /> {t("Players", "Jogadores")}</Link>
    {!player.published && <p className="notice">{t("Private profile preview.", "Prévia do perfil privado.")} <Link href="/perfil">{t("Publish profile", "Publicar perfil")}</Link></p>}
    <div className="profile-cover" style={{ "--profile-accent": accent } as CSSProperties} />
    <div className="profile-intro"><Avatar name={player.name} src={player.avatar} size={86} />
      {isOwner ? <Link className="button" href="/perfil">{t("Edit profile", "Editar perfil")}</Link> : <form action={toggleFollow.bind(null, id, !counts.following_viewed)}>
        <button className="button" aria-pressed={counts.following_viewed}><UserPlus size={17} /> {counts.following_viewed ? t("Following", "Seguindo") : t("Follow", "Seguir")}</button>
      </form>}
    </div>
    <h1 className="page-title">{player.name}</h1>
    {player.bio && <p className="bio">{player.bio}</p>}
    <dl className="stats">
      <div><dt>{t("Followers", "Seguidores")}</dt><dd>{counts.followers}</dd></div><div><dt>{t("Following", "Seguindo")}</dt><dd>{counts.following}</dd></div>
      <div><dt>{t("Launcher sessions", "Sessões pelo launcher")}</dt><dd>{counts.sessions}</dd></div>
      {player.show_hours && player.steam_minutes !== null && <div><dt>{t("Steam playtime", "Horas na Steam")}</dt><dd>{(player.steam_minutes / 60).toLocaleString(locale, { maximumFractionDigits: 1 })} h</dd></div>}
      {counts.imported && <div><dt>{t("Steam achievements", "Conquistas Steam")}</dt><dd>{counts.achievements}</dd></div>}
    </dl>
    <div className="home-grid">
      <section><h2>{t("Recent activity", "Atividade recente")}</h2>
        {events.slice(0, 20).map((event) => <ActivityCard key={event.id} event={event} path={path} />)}
        {!events.length && <p className="empty">{t("No activity has been shared.", "Nenhuma atividade publicada.")}</p>}
      </section>
      <aside><h2>{t("Favorite tables", "Mesas favoritas")}</h2>
        {topTables.length ? <div className="panel"><TableRows tables={topTables} favorites={favorites} next={path} /></div>
          : <p className="empty">{t("No favorite tables.", "Nenhuma mesa favorita.")}</p>}
        {mostOpened.length > 0 && <section className="aside-section"><h2>{t("Most opened", "Mais abertas")}</h2><ul className="rank">
          {mostOpened.map((entry) => <li key={entry.table_slug}><Link href={`/mesas/${entry.table_slug}`}>{findTable(entry.table_slug)?.name}</Link><span>{entry.count} {entry.count === 1 ? t("session", "sessão") : t("sessions", "sessões")}</span></li>)}
        </ul></section>}
      </aside>
    </div>
  </>;
}
