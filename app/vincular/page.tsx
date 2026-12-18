import Link from "next/link";
import { approvePairing } from "@/app/actions";
import { currentPlayer, loginHref } from "@/lib/auth";
import { translator } from "@/lib/locale";

export default async function PairPage({ searchParams }: { searchParams: Promise<{ erro?: string; ok?: string }> }) {
  const [player, query, t] = await Promise.all([currentPlayer(), searchParams, translator()]);
  return <div className="narrow"><h1 className="page-title">{t("Link launcher", "Vincular launcher")}</h1>
    {query.ok && player ? <div className="panel settings"><h2>{t("Launcher linked", "Launcher vinculado")}</h2><p>{t("Return to the launcher to play.", "Volte ao launcher para jogar.")}</p><Link className="text-link" href="/perfil">{t("My profile", "Meu perfil")}</Link></div>
      : <div className="panel settings">
        {query.erro && <p className="notice" role="status">{t("This code is invalid, expired, or already used. Generate a new code in the launcher.", "Código inválido, expirado ou já usado. Gere outro no launcher.")}</p>}
        {player ? <form action={approvePairing} className="form-stack">
          <label>{t("Code shown in the launcher", "Código exibido no launcher")}<input name="code" maxLength={10} minLength={10} required autoComplete="off" spellCheck={false} /></label>
          <button className="button primary">{t(`Link to ${player.name}'s account`, `Vincular à conta de ${player.name}`)}</button>
        </form> : <a className="button primary" href={loginHref("/vincular")}>{t("Sign in with Steam", "Entrar com Steam")}</a>}
      </div>}
  </div>;
}
