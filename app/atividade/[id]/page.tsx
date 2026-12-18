import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Trash2 } from "lucide-react";
import { z } from "zod";
import { addComment, removeComment } from "@/app/actions";
import { ActivityCard, Avatar } from "@/app/ui";
import { currentPlayer, loginHref } from "@/lib/auth";
import { activities } from "@/lib/data";
import { db, sql } from "@/lib/db";
import { translator } from "@/lib/locale";

export default async function ActivityPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ erro?: string }> }) {
  const [{ id }, { erro }, player, t] = await Promise.all([params, searchParams, currentPlayer(), translator()]);
  if (!z.uuid().safeParse(id).success) notFound();
  const [event] = await activities({ id, viewer: player?.id });
  if (!event) notFound();
  const comments = await db().execute<{ id: string; player_id: string; name: string; avatar: string | null; body: string }>(sql`
    select c.id, c.player_id, p.name, p.avatar, c.body from comments c
    join players p on p.id = c.player_id where c.activity_id = ${id} and p.published
    order by c.created_at desc, c.id desc limit 100
  `);
  const path = `/atividade/${id}`;
  return <div className="narrow">
    <Link className="back" href="/#feed"><ArrowLeft size={16} /> {t("Activity", "Atividade")}</Link>
    <h1 className="page-title">{t("Activity", "Atividade")}</h1>
    <ActivityCard event={event} path={path} detail />
    <section id="comentarios" className="comments"><h2>{t("Comments", "Comentários")}</h2>
      {erro && <p role="status" className="notice">{t("Write a comment of up to 500 characters.", "Escreva um comentário com até 500 caracteres.")}</p>}
      {player?.published ? <form className="form-stack panel settings" action={addComment.bind(null, id)}>
        <label>{t("Your comment", "Seu comentário")}<textarea name="body" rows={3} maxLength={500} required /></label>
        <button className="button primary">{t("Post comment", "Comentar")}</button>
      </form> : player ? <Link href="/perfil?publicar=1" className="button">{t("Publish profile to comment", "Publicar perfil para comentar")}</Link>
        : <a href={loginHref(path)} className="button">{t("Sign in to comment", "Entrar para comentar")}</a>}
      {!comments.length && <p className="meta local-info">{t("No comments yet.", "Nenhum comentário ainda.")}</p>}
      {comments.map((comment) => <article className="comment" key={comment.id}>
        <Avatar name={comment.name} src={comment.avatar} size={34} />
        <div><Link className="strong-link" href={`/jogadores/${comment.player_id}`}>{comment.name}</Link><p>{comment.body}</p></div>
        {player && (player.id === comment.player_id || player.id === event.player_id) && <form action={removeComment.bind(null, comment.id, event.id)}>
          <button className="icon-button" aria-label={t("Delete comment", "Excluir comentário")}><Trash2 size={16} /></button>
        </form>}
      </article>)}
    </section>
  </div>;
}
