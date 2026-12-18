import Link from "next/link";
import { ArrowDownToLine, ArrowUpRight, CircleDot, Heart, MessageCircle, Star } from "lucide-react";
import { setReaction, toggleFavorite } from "@/app/actions";
import { findTable, type Table } from "@/lib/catalog";
import type { Activity } from "@/lib/data";
import { getLocale, translator } from "@/lib/locale";

export function Avatar({ name, src, size = 42 }: { name: string; src: string | null; size?: number }) {
  const safe = src && /^https:\/\/[^/]+\.(?:steamstatic|akamaihd)\.net\/|^https:\/\/[^/]+\.steamstatic\.com\//.test(src);
  return <span className="avatar" style={{ width: size, height: size }}>
    {safe ? <img src={src!} width={size} height={size} alt="" referrerPolicy="no-referrer" /> : name.trim().slice(0, 2).toUpperCase()}
  </span>;
}

export function TableIcon({ table }: { table: Table }) {
  return <span className={`table-icon ${table.slug}`}><CircleDot size={27} strokeWidth={1.65} /></span>;
}

export async function TableDescription({ table }: { table: Table }) {
  const t = await translator();
  return <>{table.variant === "classic" ? t("Classic", "Clássica") : "Deluxe"}{table.free && t(" · Free", " · Gratuita")}</>;
}

export async function TableRows({ tables, favorites, next, interactive = false }: {
  tables: Table[]; favorites: string[]; next: string; interactive?: boolean;
}) {
  const t = await translator();
  return <div className="table-rows">{tables.map((table) => {
    const active = favorites.includes(table.slug);
    return <div className="table-row" key={table.slug}>
      <Link href={`/mesas/${table.slug}`} className="table-link"><TableIcon table={table} />
        <span><strong>{table.name}</strong><small><TableDescription table={table} /></small></span>
      </Link>
      {interactive ? <form action={toggleFavorite.bind(null, table.slug, next, !active)}>
        <button className={`icon-button ${active ? "selected" : ""}`} aria-label={active ? t(`Remove ${table.name} from favorites`, `Desfavoritar ${table.name}`) : t(`Favorite ${table.name}`, `Favoritar ${table.name}`)} aria-pressed={active}><Star size={19} /></button>
      </form> : <Link className="icon-button" href={`/mesas/${table.slug}`} aria-label={t(`Open ${table.name}`, `Abrir ${table.name}`)}><ArrowUpRight size={18} /></Link>}
    </div>;
  })}</div>;
}

export async function ActivityCard({ event, path, detail = false }: { event: Activity; path: string; detail?: boolean }) {
  const [locale, t] = await Promise.all([getLocale(), translator()]);
  const table = findTable(event.table_slug);
  const link = `/atividade/${event.id}`;
  const label = new Intl.DateTimeFormat(locale, {
    day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo",
  }).format(new Date(event.occurred_at));
  return <article className="activity">
    <div className="activity-top">
      <Link href={`/jogadores/${event.player_id}`} aria-label={event.player_name}><Avatar name={event.player_name} src={event.avatar} /></Link>
      <div>
        <p><Link className="strong-link" href={`/jogadores/${event.player_id}`}>{event.player_name}</Link>{" "}
          {event.kind === "session" ? <>{t("opened", "abriu")} <Link className="strong-link" href={`/mesas/${table?.slug ?? ""}`}>{table?.name ?? t("a table", "uma mesa")}</Link> {t("through the launcher.", "pelo launcher.")}</>
            : t("unlocked a Steam achievement.", "desbloqueou uma conquista na Steam.")}</p>
        <Link href={link} className="meta"><time dateTime={new Date(event.occurred_at).toISOString()}>{label}</time></Link>
      </div>
    </div>
    {event.kind === "achievement" && <p className="achievement-name">{event.name} {table && <Link href={`/mesas/${table.slug}`}>↗</Link>}</p>}
    {event.count > 1 && <p className="activity-detail">{event.count} {t("sessions that day", "sessões no dia")}</p>}
    <div className="activity-actions">
      <form action={setReaction.bind(null, event.id, path, !event.reacted)}>
        <button className={`reaction ${event.reacted ? "selected" : ""}`} aria-label={t("Like", "Curtir")} aria-pressed={event.reacted}><Heart size={17} /> {event.reactions}</button>
      </form>
      <Link className="reaction" href={`${detail ? "" : link}#comentarios`}><MessageCircle size={17} /> {event.comments} <span>{event.comments === 1 ? t("comment", "comentário") : t("comments", "comentários")}</span></Link>
      {!detail && <Link className="activity-open icon-button" href={link} aria-label={t("Open activity", "Abrir atividade")}><ArrowUpRight size={17} /></Link>}
    </div>
  </article>;
}

export async function LauncherLink() {
  const t = await translator();
  return <Link className="button primary" href="/launcher"><ArrowDownToLine size={17} /> {t("Windows launcher", "Launcher para Windows")}</Link>;
}
