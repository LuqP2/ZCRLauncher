import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { cache } from "react";
import { db, dbConfigured, sql } from "@/lib/db";

export const sessionCookie = "zl_session";
export const stateCookie = "zl_steam_state";
export const sessionLifetime = 30 * 24 * 60 * 60;
export const hash = (value: string) => createHash("sha256").update(value).digest("hex");
export const secret = () => randomBytes(32).toString("base64url");

export function origin() {
  return new URL(process.env.APP_ORIGIN ?? "http://localhost:3000").origin;
}

export function cookieOptions(maxAge: number) {
  return { httpOnly: true, secure: origin().startsWith("https:"), sameSite: "lax" as const, path: "/", maxAge };
}

export type Player = {
  id: string;
  name: string;
  avatar: string | null;
  bio: string;
  accent: string;
  published: boolean;
  share_activity: boolean;
  show_hours: boolean;
  steam_minutes: number | null;
};

export const currentPlayer = cache(async () => {
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!token || !dbConfigured) return null;
  const [player] = await db().execute<Player>(sql`
    select p.* from web_sessions s join players p on p.id = s.player_id
    where s.token_hash = ${hash(token)} and s.expires_at > now()
  `);
  return player ?? null;
});

export async function devicePlayer(request: Request) {
  const match = /^Bearer ([a-zA-Z0-9_-]{43})$/.exec(request.headers.get("authorization") ?? "");
  if (!match || !dbConfigured) return null;
  const [player] = await db().execute<Player>(sql`
    select p.* from devices d join players p on p.id = d.player_id where d.token_hash = ${hash(match[1])}
  `);
  return player ?? null;
}

export function loginHref(next = "/perfil") {
  return `/api/auth/login?next=${encodeURIComponent(next)}`;
}

export function safeNext(value: unknown) {
  if (typeof value !== "string" || !value.startsWith("/") || /^\/[/\\]/.test(value) || /[\\\u0000-\u001f]/.test(value)) return "/perfil";
  const target = new URL(value, origin());
  return target.origin === origin() ? target.pathname + target.search : "/perfil";
}
