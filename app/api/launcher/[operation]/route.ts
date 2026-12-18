import { createHash, randomBytes } from "node:crypto";
import { after } from "next/server";
import { z } from "zod";
import { hash, origin, devicePlayer } from "@/lib/auth";
import { findTable } from "@/lib/catalog";
import { db, dbConfigured, sql } from "@/lib/db";
import { favoriteSlugs, recordGameSession, setFavorite } from "@/lib/data";
import { syncAchievements } from "@/lib/achievements";

export const dynamic = "force-dynamic";
const pairingInput = z.object({ proof: z.string().regex(/^[\w-]{43}$/) });
const gameSession = z.object({
  id: z.uuid(), tableSlug: z.string().refine((slug) => Boolean(findTable(slug))),
  startedAt: z.iso.datetime(), endedAt: z.iso.datetime(),
}).refine(({ startedAt, endedAt }) => {
  const start = Date.parse(startedAt);
  const end = Date.parse(endedAt);
  return end > start && end <= Date.now() + 5 * 60_000;
});

const error = (message: string, status: number) => Response.json({ error: message }, { status });
const unavailable = () => error("Database unavailable.", 503);

export async function POST(request: Request, { params }: { params: Promise<{ operation: string }> }) {
  if (!dbConfigured) return unavailable();
  const { operation } = await params;
  if (operation === "pair") {
    const attempt = pairingInput.safeParse(await request.json().catch(() => null));
    if (!attempt.success) return error("Invalid pairing request.", 400);
    const code = randomBytes(5).toString("hex").toUpperCase();
    const proofHash = hash(attempt.data.proof);
    await db().transaction(async (tx) => {
      await tx.execute(sql`delete from pairing_requests where expires_at <= now()`);
      await tx.execute(sql`
        insert into pairing_requests (code, proof_hash, expires_at)
        values (${code}, ${proofHash}, now() + interval '10 minutes')
        on conflict (proof_hash) do nothing
      `);
    });
    const [pairing] = await db().execute<{ code: string }>(sql`
      select code from pairing_requests where proof_hash = ${proofHash}
    `);
    return Response.json({ code: pairing.code, verificationUrl: `${origin()}/vincular` });
  }
  if (operation === "token") {
    const attempt = pairingInput.safeParse(await request.json().catch(() => null));
    if (!attempt.success) return error("Invalid pairing request.", 400);
    const proof = attempt.data.proof;
    const proofHash = hash(proof);
    return db().transaction(async (tx) => {
      const [pairing] = await tx.execute<{ code: string; player_id: string | null; issued: boolean }>(sql`
        select code, player_id, issued from pairing_requests where proof_hash = ${proofHash} and expires_at > now() for update
      `);
      if (!pairing) return error("The pairing code expired.", 410);
      if (!pairing.player_id) return Response.json({ status: "pending" }, { status: 202 });
      const credential = createHash("sha256").update(`zl:device:${pairing.code}:${proof}`).digest("base64url");
      const credentialHash = hash(credential);
      if (pairing.issued) {
        const [device] = await tx.execute(sql`select 1 from devices where token_hash = ${credentialHash}`);
        if (!device) return error("The pairing was revoked.", 410);
      } else {
        await tx.execute(sql`insert into devices (token_hash, player_id) values (${credentialHash}, ${pairing.player_id})`);
        await tx.execute(sql`update pairing_requests set issued = true where proof_hash = ${proofHash}`);
      }
      return Response.json({ token: credential, playerId: pairing.player_id });
    });
  }
  if (operation === "sessions") {
    const player = await devicePlayer(request);
    if (!player) return error("Link the launcher again.", 401);
    const session = gameSession.safeParse(await request.json().catch(() => null));
    if (!session.success) return error("Invalid session.", 422);
    const inserted = await recordGameSession(player.id, session.data);
    if (inserted) after(() => syncAchievements(player.id));
    return Response.json({ id: session.data.id, inserted }, { status: inserted ? 201 : 200 });
  }
  if (operation === "favorites") {
    const player = await devicePlayer(request);
    if (!player) return error("Link the launcher again.", 401);
    const favorite = z.object({
      slug: z.string().refine((slug) => Boolean(findTable(slug))), active: z.boolean(),
    }).safeParse(await request.json().catch(() => null));
    if (!favorite.success) return error("Invalid table.", 422);
    const { slug, active } = favorite.data;
    await setFavorite(player.id, slug, active);
    return Response.json({ favorites: await favoriteSlugs(player.id) });
  }
  return error("Not found.", 404);
}

export async function GET(request: Request, { params }: { params: Promise<{ operation: string }> }) {
  if ((await params).operation !== "me") return error("Not found.", 404);
  if (!dbConfigured) return unavailable();
  const player = await devicePlayer(request);
  if (!player) return error("Link the launcher again.", 401);
  return Response.json({
    id: player.id, name: player.name, favorites: await favoriteSlugs(player.id),
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function DELETE(request: Request, { params }: { params: Promise<{ operation: string }> }) {
  if ((await params).operation !== "me") return error("Not found.", 404);
  if (!dbConfigured) return unavailable();
  const player = await devicePlayer(request);
  if (!player) return error("Invalid session.", 401);
  const credential = request.headers.get("authorization")!.slice("Bearer ".length);
  await db().execute(sql`delete from devices where token_hash = ${hash(credential)} and player_id = ${player.id}`);
  return new Response(null, { status: 204 });
}
