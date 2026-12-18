import Link from "next/link";
import { ArrowRight, Radio } from "lucide-react";
import { z } from "zod";
import { ActivityCard, LauncherLink, TableRows } from "@/app/ui";
import { currentPlayer, loginHref } from "@/lib/auth";
import { tables } from "@/lib/catalog";
import { activities, favoriteSlugs, recordVisit } from "@/lib/data";
import { dbConfigured } from "@/lib/db";
import { translator } from "@/lib/locale";

export default async function Home({ searchParams }: { searchParams: Promise<{ feed?: string; auth?: string; antes?: string }> }) {
  const [query, t] = await Promise.all([searchParams, translator()]);
  const following = query.feed === "seguindo";
  const player = await currentPlayer();
  const viewer = player?.id;
  const before = z.uuid().safeParse(query.antes).data;
  const [events, favorites] = await Promise.all([
    activities({ viewer, following, before }),
    viewer ? favoriteSlugs(viewer) : [],
    viewer ? recordVisit(viewer) : undefined,
  ]);
  const path = following ? "/?feed=seguindo" : "/";
  const authMessage = new Map([
    ["configuration", t("Steam sign-in is not configured on this server.", "O servidor ainda precisa ser configurado para entrar com Steam.")],
    ["invite", t("Your Steam account has not been invited to the beta yet.", "Sua conta Steam ainda não tem convite para o beta.")],
    ["failed", t("Steam could not verify your sign-in. Please try again.", "A Steam não confirmou o login. Tente entrar novamente.")],
  ]).get(query.auth ?? "");

  return <>
    {authMessage && <p role="status" className="notice">{authMessage}</p>}
    <section className="hero">
      <div className="hero-content"><p className="hero-label"><Radio size={17} /> {t("PINBALL COMMUNITY", "COMUNIDADE DE PINBALL")}</p>
        <h1>Zaccaria<br />{t("Club", "Clube")}<span>.</span></h1>
        <p>{t("Follow your favorite players, discover tables, and share your sessions.", "Acompanhe seus jogadores favoritos, descubra mesas e compartilhe a atividade das suas sessões.")}</p>
        <LauncherLink />
      </div>
    </section>
    <div className="home-grid">
      <section aria-labelledby="feed">
        <h2 id="feed">{t("Activity", "Atividade")}</h2>
        <nav className="tabs" aria-label="Feed">
          <Link className={!following ? "active" : ""} href="/#feed">{t("Community", "Comunidade")}</Link>
          <Link className={following ? "active" : ""} href="/?feed=seguindo#feed">{t("Following", "Seguindo")}</Link>
        </nav>
        {events.slice(0, 20).map((event) => <ActivityCard key={event.id} event={event} path={path} />)}
        {!events.length && <div className="empty">
          <Radio size={28} />
          <h3>{following ? t("Your activity feed", "Sua seleção de atividades") : t("No activity has been shared yet", "Nenhuma atividade publicada ainda")}</h3>
          <p>{following ? t("Follow players or favorite a table to see their activity here.", "Siga jogadores ou favorite uma mesa para acompanhar a atividade aqui.") : t("Sessions shared from the launcher appear here.", "As sessões compartilhadas pelo launcher aparecem aqui.")}</p>
          {following && !viewer ? <a className="text-link" href={loginHref(path)}>{t("Sign in with Steam", "Entrar com Steam")} <ArrowRight size={15} /></a>
            : <Link className="text-link" href={following ? "/jogadores" : "/mesas"}>{following ? t("Browse players", "Ver jogadores") : t("Explore tables", "Explorar mesas")} <ArrowRight size={15} /></Link>}
        </div>}
        {events.length > 20 && <Link className="button" href={`${path}${following ? "&" : "?"}antes=${events[19].id}#feed`}>{t("Older activity", "Atividades anteriores")}</Link>}
        {!dbConfigured && <p className="meta local-info">{t("The feed will be available once the database is configured.", "O feed será conectado após configurar o banco de dados.")}</p>}
      </section>
      <aside><div className="section-heading"><h2>{t("Tables", "Mesas")}</h2><Link className="text-link" href="/mesas">{t("View all", "Ver todas")} <ArrowRight size={15} /></Link></div>
        <div className="panel"><TableRows tables={tables} favorites={favorites} next="/" interactive={Boolean(viewer)} /></div>
      </aside>
    </div>
  </>;
}
