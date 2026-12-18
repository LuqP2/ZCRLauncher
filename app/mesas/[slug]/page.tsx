import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight, Star } from "lucide-react";
import { toggleFavorite } from "@/app/actions";
import { ActivityCard, LauncherLink, TableDescription, TableIcon } from "@/app/ui";
import { currentPlayer } from "@/lib/auth";
import { findTable } from "@/lib/catalog";
import { activities, favoriteSlugs } from "@/lib/data";
import { translator } from "@/lib/locale";

export default async function TablePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const table = findTable(slug);
  if (!table) notFound();
  const [player, t] = await Promise.all([currentPlayer(), translator()]);
  const [events, favorites] = await Promise.all([
    activities({ viewer: player?.id, table: slug }),
    player ? favoriteSlugs(player.id) : Promise.resolve<string[]>([]),
  ]);
  const path = `/mesas/${slug}`;
  const active = favorites.includes(slug);
  return <div className="narrow">
    <Link className="back" href="/mesas"><ArrowLeft size={16} /> {t("Tables", "Mesas")}</Link>
    <div className="table-banner">
      <TableIcon table={table} /><div><p className="meta"><TableDescription table={table} /></p><h1 className="page-title">{table.name}</h1></div>
    </div>
    <div className="button-row">
      <form action={toggleFavorite.bind(null, slug, path, !active)}>
        <button className={`button ${active ? "selected" : ""}`} aria-pressed={active}><Star size={17} /> {active ? t("Favorited", "Favoritada") : t("Favorite", "Favoritar")}</button>
      </form>
      <a className="button" href={table.steamUrl} target="_blank" rel="noreferrer">{t("View on Steam", "Ver na Steam")} <ArrowUpRight size={16} /></a>
      <LauncherLink />
    </div>
    <h2>{t("Recent activity", "Atividade recente")}</h2>
    {events.slice(0, 20).map((event) => <ActivityCard key={event.id} event={event} path={path} />)}
    {!events.length && <p className="empty">{t("No sessions have been shared for this table yet.", "Nenhuma sessão compartilhada nesta mesa ainda.")}</p>}
  </div>;
}
