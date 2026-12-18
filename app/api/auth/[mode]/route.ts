import { cookies } from "next/headers";
import { after, NextResponse } from "next/server";
import { cookieOptions, hash, origin, safeNext, secret, sessionCookie, sessionLifetime, stateCookie } from "@/lib/auth";
import { db, dbConfigured, sql } from "@/lib/db";
import { openIdUrl, steamProfile, verifySteam } from "@/lib/steam";
import { syncAchievements } from "@/lib/achievements";

function callback(state: string) {
  return `${origin()}/api/auth/callback?state=${state}`;
}

export async function GET(request: Request, { params }: { params: Promise<{ mode: string }> }) {
  const { mode } = await params;
  const query = new URL(request.url).searchParams;
  const jar = await cookies();
  if (!dbConfigured || !process.env.STEAM_WEB_API_KEY) {
    return NextResponse.redirect(new URL("/?auth=configuration", origin()));
  }

  if (mode === "login") {
    const state = secret();
    jar.set(stateCookie, JSON.stringify({ state, next: safeNext(query.get("next")) }), cookieOptions(600));
    return NextResponse.redirect(openIdUrl(callback(state), origin()));
  }
  if (mode !== "callback") return new Response(null, { status: 404 });

  const cached = jar.get(stateCookie)?.value;
  jar.delete(stateCookie);
  try {
    const challenge = cached ? JSON.parse(cached) : null;
    if (typeof challenge?.state !== "string" || challenge.state !== query.get("state")) throw new Error("state");
    const verified = await verifySteam(query, callback(challenge.state));
    if (!verified) throw new Error("verification");
    if (process.env.BETA_INVITE_ONLY === "true") {
      const [invite] = await db().execute(sql`select steam_id from beta_invites where steam_id = ${verified.id}`);
      if (!invite) return NextResponse.redirect(new URL("/?auth=invite", origin()));
    }

    const profile = await steamProfile(verified.id);
    const token = secret();
    await db().transaction(async (tx) => {
      await tx.execute(sql`
        insert into players (id, name, avatar, steam_minutes)
        values (${verified.id}, ${profile.name ?? "Steam player"}, ${profile.avatar}, ${profile.minutes})
        on conflict (id) do update set
          name = coalesce(${profile.name ?? null}, players.name),
          avatar = coalesce(excluded.avatar, players.avatar), steam_minutes = excluded.steam_minutes
      `);
      await tx.execute(sql`
        insert into web_sessions (token_hash, player_id, steam_nonce, expires_at)
        values (${hash(token)}, ${verified.id}, ${hash(verified.nonce)}, now() + interval '30 days')
      `);
    });
    jar.set(sessionCookie, token, cookieOptions(sessionLifetime));
    after(() => syncAchievements(verified.id));
    return NextResponse.redirect(new URL(safeNext(challenge.next), origin()));
  } catch {
    return NextResponse.redirect(new URL("/?auth=failed", origin()));
  }
}
