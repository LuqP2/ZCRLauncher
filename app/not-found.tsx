import Link from "next/link";
import { translator } from "@/lib/locale";

export default async function NotFound() {
  const t = await translator();
  return <div className="narrow">
    <h1 className="page-title">{t("Page unavailable", "Página indisponível")}</h1>
    <p className="empty">{t("The address may have changed, or the content may be private.", "O endereço pode ter mudado ou o conteúdo pode estar privado.")}</p>
    <div className="button-row"><Link className="button primary" href="/">{t("Back to community", "Voltar à comunidade")}</Link></div>
  </div>;
}
