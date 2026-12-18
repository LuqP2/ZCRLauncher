import type { Metadata } from "next";
import Link from "next/link";
import { CircleDot } from "lucide-react";
import { Avatar } from "@/app/ui";
import { currentPlayer, loginHref } from "@/lib/auth";
import { getLocale, translator } from "@/lib/locale";
import { LanguagePicker } from "@/app/language-picker";
import "./styles.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await translator();
  return { title: t("Zaccaria Club", "Zaccaria Clube"), description: t("Zaccaria Pinball players, tables, and activity.", "Jogadores, mesas e atividades de Zaccaria Pinball.") };
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const [player, locale, t] = await Promise.all([currentPlayer(), getLocale(), translator()]);
  return <html lang={locale}><body>
    <header className="site-header"><div className="shell header-inner">
      <Link href="/" className="brand"><span className="brand-mark"><CircleDot size={23} /></span> Zaccaria<span className="brand-club">{t("Club", "Clube")}</span></Link>
      <nav aria-label={t("Main navigation", "Principal")}><Link href="/">{t("Community", "Comunidade")}</Link><Link href="/mesas">{t("Tables", "Mesas")}</Link><Link href="/jogadores">{t("Players", "Jogadores")}</Link></nav>
      <div className="header-controls"><LanguagePicker locale={locale} />
        {player ? <Link href="/perfil" className="account"><Avatar name={player.name} src={player.avatar} size={32} /> <span>{t("My profile", "Meu perfil")}</span></Link>
          : <a href={loginHref()} className="button header-login">{t("Sign in with Steam", "Entrar com Steam")}</a>}
      </div>
    </div></header>
    <main className="shell main">{children}</main>
    <footer className="shell site-footer"><span>{t("Zaccaria Club", "Zaccaria Clube")}</span><span>{t("Independent community project.", "Projeto comunitário independente.")}</span><Link href="/launcher">{t("Windows launcher", "Launcher para Windows")}</Link></footer>
  </body></html>;
}
