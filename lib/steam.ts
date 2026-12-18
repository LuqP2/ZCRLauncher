import { z } from "zod";

const endpoint = "https://steamcommunity.com/openid/login";
const namespace = "http://specs.openid.net/auth/2.0";
const identifierSelect = `${namespace}/identifier_select`;
const steamIdPattern = /^https?:\/\/steamcommunity\.com\/openid\/id\/(\d{17})$/;

export function openIdUrl(returnTo: string, origin: string) {
  const url = new URL(endpoint);
  url.search = new URLSearchParams({
    "openid.ns": namespace,
    "openid.mode": "checkid_setup",
    "openid.return_to": returnTo,
    "openid.realm": origin,
    "openid.identity": identifierSelect,
    "openid.claimed_id": identifierSelect,
  }).toString();
  return url;
}

export async function verifySteam(query: URLSearchParams, returnTo: string) {
  const fields = ["op_endpoint", "claimed_id", "identity", "return_to", "response_nonce", "assoc_handle"];
  if (fields.some((field) => query.getAll(`openid.${field}`).length !== 1)) return null;
  const signed = query.get("openid.signed")?.split(",") ?? [];
  const identity = query.get("openid.claimed_id") ?? "";
  const id = steamIdPattern.exec(identity)?.[1];
  const nonce = query.get("openid.response_nonce") ?? "";
  const time = Date.parse(nonce.slice(0, 20));
  if (!id || !Number.isFinite(time) || Math.abs(Date.now() - time) > 10 * 60_000 ||
      fields.some((field) => !signed.includes(field)) ||
      query.get("openid.mode") !== "id_res" || query.get("openid.op_endpoint") !== endpoint ||
      query.get("openid.identity") !== identity || query.get("openid.return_to") !== returnTo) return null;

  const body = new URLSearchParams([...query].filter(([key]) => key.startsWith("openid.")));
  body.set("openid.mode", "check_authentication");
  const response = await fetch(endpoint, { method: "POST", body, redirect: "error", signal: AbortSignal.timeout(10_000) });
  if (!response.ok || !(await response.text()).split(/\r?\n/).includes("is_valid:true")) return null;
  return { id, nonce };
}

export async function steamApi(path: string, id: string, extra: Record<string, string> = {}): Promise<unknown> {
  const key = process.env.STEAM_WEB_API_KEY;
  if (!key) return null;
  const url = new URL(path, "https://api.steampowered.com");
  url.search = new URLSearchParams({ key, ...extra }).toString();
  try {
    const response = await fetch(url, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8_000) });
    return response.ok ? await response.json() : null;
  } catch {
    console.warn(`Steam unavailable for ${path} (…${id.slice(-4)}).`);
    return null;
  }
}

const summaries = z.object({ response: z.object({ players: z.array(z.object({
  steamid: z.string(), personaname: z.string().min(1).max(128), avatarfull: z.string().url(),
})) }) });
const ownedGames = z.object({ response: z.object({ games: z.array(z.object({
  appid: z.number(), playtime_forever: z.number().int().nonnegative(),
})).optional() }) });

export async function steamProfile(id: string) {
  const [summary, games] = await Promise.all([
    steamApi("/ISteamUser/GetPlayerSummaries/v2/", id, { steamids: id }),
    steamApi("/IPlayerService/GetOwnedGames/v1/", id, {
      steamid: id, include_played_free_games: "true", "appids_filter[0]": "444930",
    }),
  ]);
  const parsedSummary = summaries.safeParse(summary);
  const parsedGames = ownedGames.safeParse(games);
  const profile = parsedSummary.data?.response.players.find((player) => player.steamid === id);
  return {
    name: profile?.personaname,
    avatar: profile?.avatarfull.startsWith("https://") ? profile.avatarfull : null,
    minutes: parsedGames.data?.response.games?.find((game) => game.appid === 444930)?.playtime_forever ?? null,
  };
}
