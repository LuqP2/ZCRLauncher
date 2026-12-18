import { Search } from "lucide-react";
import { TableRows } from "@/app/ui";
import { currentPlayer } from "@/lib/auth";
import { tables } from "@/lib/catalog";
import { favoriteSlugs } from "@/lib/data";
import { translator } from "@/lib/locale";

export default async function TablesPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const [query, player, t] = await Promise.all([searchParams, currentPlayer(), translator()]);
  const q = typeof query.q === "string" ? query.q : "";
  const favorites = player ? await favoriteSlugs(player.id) : [];
  const matches = tables.filter((table) => `${table.name} ${table.variant === "classic" ? t("Classic", "Clássica") : "Deluxe"}`.toLowerCase().includes(q.trim().toLowerCase()));
  return <div className="narrow">
    <h1 className="page-title">{t("Tables", "Mesas")}</h1>
    <form className="search" method="get"><Search size={19} /><input name="q" defaultValue={q} placeholder={t("Search tables", "Buscar mesa")} aria-label={t("Search tables", "Buscar mesa")} /><button className="button">{t("Search", "Buscar")}</button></form>
    <section className="panel"><TableRows tables={matches} favorites={favorites} next="/mesas" interactive={Boolean(player)} />
      {!matches.length && <p className="empty">{t("No tables found.", "Nenhuma mesa encontrada.")}</p>}
    </section>
  </div>;
}
