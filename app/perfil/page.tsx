import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { logout, saveProfile } from "@/app/actions";
import { Avatar } from "@/app/ui";
import { currentPlayer, loginHref } from "@/lib/auth";
import { accents } from "@/lib/catalog";
import { translator } from "@/lib/locale";

export default async function ProfileSettings({ searchParams }: { searchParams: Promise<{ salvo?: string; publicar?: string }> }) {
  const [player, query, t] = await Promise.all([currentPlayer(), searchParams, translator()]);
  if (!player) redirect(loginHref());
  return <div className="narrow">
    <h1 className="page-title">{t("My profile", "Meu perfil")}</h1>
    {query.salvo && <p className="notice" role="status">{t("Profile saved.", "Perfil salvo.")}</p>}
    {query.publicar && <p className="notice" role="status">{t("Publish your profile to comment.", "Publique seu perfil para comentar.")}</p>}
    <div className="panel settings">
      <div className="settings-header"><Avatar name={player.name} src={player.avatar} size={62} /><div><strong>{player.name}</strong><p className="meta">{t("Steam account", "Conta Steam")}</p></div>
        <Link className="text-link" href={`/jogadores/${player.id}`}>{player.published ? t("Public profile", "Perfil público") : t("Preview", "Prévia")} <ArrowUpRight size={16} /></Link></div>
      <form className="form-stack" action={saveProfile}>
        <label>{t("Bio", "Biografia")}<textarea name="bio" defaultValue={player.bio} maxLength={400} rows={4} /></label>
        <label>{t("Accent color", "Cor de destaque")}<select name="accent" defaultValue={player.accent}>{Object.entries(accents).map(([key, color]) => <option value={key} key={key}>{t(color.labels[0], color.labels[1])}</option>)}</select></label>
        <label className="check"><input name="published" type="checkbox" defaultChecked={player.published} /> {t("Publish my profile", "Publicar meu perfil")}</label>
        <label className="check"><input name="share_activity" type="checkbox" defaultChecked={player.share_activity} /> {t("Share activity automatically in the feed", "Compartilhar atividade automaticamente no feed")}</label>
        <label className="check"><input name="show_hours" type="checkbox" defaultChecked={player.show_hours} /> {t("Show Steam playtime when available", "Mostrar horas na Steam quando disponíveis")}</label>
        <button className="button primary">{t("Save profile", "Salvar perfil")}</button>
      </form>
    </div>
    <div className="button-row"><Link className="button" href="/vincular">{t("Link launcher", "Vincular launcher")}</Link><form action={logout}><button className="button">{t("Sign out", "Sair")}</button></form></div>
  </div>;
}
