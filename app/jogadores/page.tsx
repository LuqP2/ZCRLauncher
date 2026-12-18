import Link from "next/link";
import { ArrowUpRight, Search } from "lucide-react";
import { Avatar } from "@/app/ui";
import { db, dbConfigured, sql } from "@/lib/db";
import { translator } from "@/lib/locale";

export default async function PlayersPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const [query, t] = await Promise.all([searchParams, translator()]);
  const q = typeof query.q === "string" ? query.q : "";
  const term = q.trim().slice(0, 100);
  const players = dbConfigured ? await db().execute<{ id: string; name: string; avatar: string | null; bio: string }>(sql`
    select id, name, avatar, bio from players where published and strpos(lower(name), lower(${term})) > 0
    order by lower(name), id limit 50
  `) : [];
  return <div className="narrow">
    <h1 className="page-title">{t("Players", "Jogadores")}</h1>
    <form className="search" method="get"><Search size={19} /><input name="q" defaultValue={q} placeholder={t("Search players", "Buscar jogador")} aria-label={t("Search players", "Buscar jogador")} /><button className="button">{t("Search", "Buscar")}</button></form>
    <div className="panel">
      {players.map((player) => <Link className="player-row" key={player.id} href={`/jogadores/${player.id}`}>
        <Avatar name={player.name} src={player.avatar} /><span><strong>{player.name}</strong>{player.bio && <small>{player.bio}</small>}</span><ArrowUpRight size={18} />
      </Link>)}
      {!players.length && <p className="empty">{term ? t("No players found.", "Nenhum jogador encontrado.") : t("No profiles have been published yet.", "Nenhum perfil publicado ainda.")}</p>}
    </div>
  </div>;
}
