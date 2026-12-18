import Link from "next/link";
import { ArrowDownToLine } from "lucide-react";
import { translator } from "@/lib/locale";

export default async function LauncherPage() {
  const t = await translator();
  const download = process.env.LAUNCHER_DOWNLOAD_URL;
  return <div className="narrow">
    <h1 className="page-title">{t("Windows launcher", "Launcher para Windows")}</h1>
    <div className="panel settings">
      <p>{t("Open tables through Steam, see your favorites, and log sessions on your profile.", "Abra mesas pela Steam, veja seus favoritos e registre as sessões no seu perfil.")}</p>
      <ol className="steps"><li>{t("Open the launcher and choose", "Abra o launcher e clique em")} <strong>{t("Link Steam", "Vincular Steam")}</strong>.</li>
        <li>{t("Sign in from your browser and enter the code shown in the launcher.", "Entre no navegador e confirme o código mostrado no launcher.")}</li><li>{t("Select a table and choose", "Selecione uma mesa e clique em")} <strong>{t("Play", "Jogar")}</strong>.</li></ol>
      <div className="button-row">
        {download ? <a className="button primary" href={download}><ArrowDownToLine size={17} /> {t("Download for Windows", "Baixar para Windows")}</a>
          : <p className="meta">{t("The download is not available on this server yet.", "O download ainda não está disponível neste servidor.")}</p>}
        <Link className="button" href="/vincular">{t("Link launcher", "Vincular launcher")}</Link>
      </div>
    </div>
  </div>;
}
