"use server";

import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { currentPlayer, hash, loginHref, safeNext, sessionCookie } from "@/lib/auth";
import { accents, findTable } from "@/lib/catalog";
import { activityVisible, setFavorite } from "@/lib/data";
import { db, sql } from "@/lib/db";
import { localeCookie } from "@/lib/locale";

export async function setLanguage(form: FormData) {
  const locale = form.get("locale");
  if (locale !== "en" && locale !== "pt-BR") return;
  (await cookies()).set(localeCookie, locale, { path: "/", sameSite: "lax", maxAge: 365 * 24 * 60 * 60 });
}

async function requirePlayer(next: string) {
  const player = await currentPlayer();
  if (!player) redirect(loginHref(next));
  return player;
}

export async function logout() {
  const jar = await cookies();
  const token = jar.get(sessionCookie)?.value;
  if (token) await db().execute(sql`delete from web_sessions where token_hash = ${hash(token)}`);
  jar.delete(sessionCookie);
  redirect("/");
}

export async function saveProfile(form: FormData) {
  const player = await requirePlayer("/perfil");
  const bio = String(form.get("bio") ?? "").trim().slice(0, 400);
  const input = String(form.get("accent") ?? "");
  const accent = Object.hasOwn(accents, input) ? input : "vinho";
  const published = form.has("published");
  await db().execute(sql`update players set bio = ${bio}, accent = ${accent},
    published = ${published}, share_activity = ${published && form.has("share_activity")},
    show_hours = ${form.has("show_hours")} where id = ${player.id}`);
  revalidatePath("/", "layout");
  redirect("/perfil?salvo=1");
}

export async function toggleFavorite(slug: string, next: string, active: boolean) {
  const target = safeNext(next);
  const player = await requirePlayer(target);
  if (!findTable(slug)) return;
  await setFavorite(player.id, slug, active);
  revalidatePath("/", "layout");
}

export async function toggleFollow(targetId: string, active: boolean) {
  const player = await requirePlayer(`/jogadores/${targetId}`);
  if (player.id === targetId) return;
  await db().execute(active
    ? sql`insert into follows (follower_id, target_id)
          select ${player.id}, id from players where id = ${targetId} and published on conflict do nothing`
    : sql`delete from follows where follower_id = ${player.id} and target_id = ${targetId}`);
  revalidatePath("/", "layout");
}

export async function setReaction(id: string, next: string, active: boolean) {
  const player = await requirePlayer(safeNext(next));
  if (!z.uuid().safeParse(id).success) return;
  await db().execute(active
    ? sql`insert into reactions (activity_id, player_id) select a.id, ${player.id}
          from activities a join players p on p.id = a.player_id
          where a.id = ${id} and ${activityVisible} on conflict do nothing`
    : sql`delete from reactions where activity_id = ${id} and player_id = ${player.id}`);
  revalidatePath("/", "layout");
}

export async function addComment(id: string, form: FormData) {
  const target = `/atividade/${id}#comentarios`;
  const player = await requirePlayer(target);
  if (!z.uuid().safeParse(id).success) return;
  const body = String(form.get("body") ?? "").trim();
  if (!body || body.length > 500) redirect(`/atividade/${id}?erro=texto#comentarios`);
  if (!player.published) redirect("/perfil?publicar=1");
  await db().execute(sql`insert into comments (id, activity_id, player_id, body)
    select ${randomUUID()}, a.id, ${player.id}, ${body}
    from activities a join players p on p.id = a.player_id
    where a.id = ${id} and ${activityVisible}`);
  revalidatePath("/", "layout");
  redirect(target);
}

export async function removeComment(id: string, activityId: string) {
  const player = await requirePlayer(`/atividade/${activityId}`);
  if (!z.uuid().safeParse(id).success || !z.uuid().safeParse(activityId).success) return;
  await db().execute(sql`delete from comments c using activities a where c.id = ${id}
    and c.activity_id = a.id and a.id = ${activityId}
    and (c.player_id = ${player.id} or a.player_id = ${player.id})`);
  revalidatePath("/", "layout");
}

export async function approvePairing(form: FormData) {
  const player = await requirePlayer("/vincular");
  const code = String(form.get("code") ?? "").trim().toUpperCase();
  if (!/^[A-F0-9]{10}$/.test(code)) redirect("/vincular?erro=1");
  const result = await db().execute(sql`update pairing_requests set player_id = ${player.id}
    where code = ${code} and expires_at > now() and player_id is null returning code`);
  if (!result.length) redirect("/vincular?erro=1");
  redirect("/vincular?ok=1");
}
