import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { promisify } from "node:util";
import { chromium } from "playwright-core";
import postgres from "postgres";

const origin = process.env.SMOKE_ORIGIN ?? "http://127.0.0.1:3101";
const databaseUrl = process.env.SMOKE_DATABASE_URL;
assert(databaseUrl && /^(127\.0\.0\.1|localhost)$/.test(new URL(databaseUrl).hostname),
  "Aponte SMOKE_DATABASE_URL para um banco de teste dedicado no localhost.");
const db = postgres(databaseUrl, { max: 1, prepare: false });
const players = ["10000000000001001", "10000000000001002"];
const webTokens = players.map(() => randomBytes(32).toString("base64url"));
const digest = (value) => createHash("sha256").update(value).digest("hex");
const proof = randomBytes(32).toString("base64url");
const tablePath = "/mesas/time-machine";
let browser;
let insertedPlayers = false;

async function verify(response, status) {
  assert.equal(response.status(), status, `${response.url()} — ${(await response.text()).slice(0, 300)}`);
  return response;
}

async function send(context, operation, data, token) {
  return context.request.post(`${origin}/api/launcher/${operation}`, {
    data, headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
}

async function session(context, token, playerId) {
  await context.addCookies([{ url: origin, name: "zl_session", value: token, httpOnly: true }]);
  const page = await context.newPage();
  await page.goto(`${origin}/perfil`);
  await page.getByRole("heading", { name: "My profile" }).waitFor();
  assert.equal((await db`select player_id from web_sessions where token_hash = ${digest(token)}`)[0].player_id, playerId);
  return page;
}

try {
  await db.begin(async (tx) => {
    await tx`insert into players (id, name) values
      (${players[0]}, 'Lucas Teste'), (${players[1]}, 'Mia Teste')`;
    for (const [index, id] of players.entries()) {
      const token = digest(webTokens[index]);
      await tx`insert into web_sessions (token_hash, player_id, steam_nonce, expires_at)
        values (${token}, ${id}, ${token}, now() + interval '1 hour')`;
    }
  });
  insertedPlayers = true;
  browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER, headless: true });
  const [authorContext, visitorContext, publicContext] = await Promise.all([
    browser.newContext(), browser.newContext(), browser.newContext({ viewport: { width: 390, height: 844 } }),
  ]);
  const author = await session(authorContext, webTokens[0], players[0]);
  const visitor = await session(visitorContext, webTokens[1], players[1]);
  const publicPage = await publicContext.newPage();
  await publicPage.goto(origin);
  assert.equal(await publicPage.locator("html").getAttribute("lang"), "en");
  await publicPage.getByRole("heading", { name: "Activity", exact: true }).waitFor();
  await publicPage.getByRole("combobox", { name: "Language" }).selectOption("pt-BR");
  await publicPage.getByRole("heading", { name: "Atividade", exact: true }).waitFor();
  assert.equal(await publicPage.locator("html").getAttribute("lang"), "pt-BR");
  await publicPage.goto(`${origin}${tablePath}`);
  await publicPage.getByText("Clássica · Gratuita", { exact: true }).waitFor();
  await publicPage.getByRole("combobox", { name: "Idioma" }).selectOption("en");
  await publicPage.getByText("Classic · Free", { exact: true }).waitFor();
  await publicPage.reload();
  assert.equal(await publicPage.locator("html").getAttribute("lang"), "en");
  await publicPage.goto(`${origin}/jogadores/${players[0]}`);
  await publicPage.getByRole("heading", { name: "Page unavailable" }).waitFor();
  assert.equal(await author.getByLabel("Publish my profile").isChecked(), false);
  await author.getByLabel("Bio").fill("I like playing Time Machine.");
  await author.getByLabel("Accent color").selectOption("petroleo");
  for (const page of [author, visitor]) {
    await page.getByLabel("Publish my profile").check();
    await page.getByRole("button", { name: "Save profile" }).click();
    await page.getByText("Profile saved.").waitFor();
  }
  await author.getByLabel("Share activity automatically in the feed").check();
  await author.getByLabel("Show Steam playtime when available").check();
  await author.getByRole("button", { name: "Save profile" }).click();
  await author.getByText("Profile saved.").waitFor();

  const pair = await (await verify(await send(publicContext, "pair", { proof }), 200)).json();
  await verify(await send(publicContext, "token", { proof }), 202);
  await author.goto(pair.verificationUrl);
  await author.getByLabel("Code shown in the launcher").fill(pair.code);
  await author.getByRole("button", { name: /Link to/ }).click();
  await author.getByRole("heading", { name: "Launcher linked" }).waitFor();
  const device = await (await verify(await send(publicContext, "token", { proof }), 200)).json();
  const retry = await (await verify(await send(publicContext, "token", { proof }), 200)).json();
  assert.deepEqual(device, retry);
  assert.equal(device.playerId, players[0]);
  await visitor.goto(pair.verificationUrl);
  await visitor.getByLabel("Code shown in the launcher").fill(pair.code);
  await visitor.getByRole("button", { name: /Link to/ }).click();
  await visitor.getByText(/This code is invalid/).waitFor();

  const now = Date.now();
  const play = process.env.SMOKE_LAUNCHER_FIXTURE
    ? JSON.parse((await promisify(execFile)(process.env.SMOKE_LAUNCHER_FIXTURE, ["--session"], { windowsHide: true })).stdout)
    : { id: randomUUID(), tableSlug: "time-machine", startedAt: new Date(now - 70_000).toISOString(),
        endedAt: new Date(now - 50_000).toISOString() };
  const deliveries = await Promise.all([0, 1].map(() => send(publicContext, "sessions", play, device.token)));
  assert.deepEqual(deliveries.map((response) => response.status()).sort(), [200, 201]);
  await verify(await send(publicContext, "sessions", { ...play, id: randomUUID() }, device.token), 201);
  await verify(await send(publicContext, "sessions", { ...play, tableSlug: "invalid" }, device.token), 422);
  const records = await db`select id, count from activities where player_id = ${players[0]}`;
  assert.equal(records.length, 1);
  assert.equal(records[0].count, 2);
  const link = `/atividade/${records[0].id}`;

  await publicPage.goto(`${origin}/jogadores/${players[0]}`);
  await publicPage.getByRole("heading", { name: "Lucas Teste" }).waitFor();
  await publicPage.getByText("2 sessions that day").waitFor();
  assert.equal(await publicPage.getByText("Steam playtime").count(), 0);
  await db`update players set steam_minutes = 150 where id = ${players[0]}`;
  await publicPage.reload();
  await publicPage.getByText("2.5 h").waitFor();
  await publicPage.getByRole("combobox", { name: "Language" }).selectOption("pt-BR");
  await publicPage.getByText("2,5 h").waitFor();
  await publicPage.getByRole("combobox", { name: "Idioma" }).selectOption("en");
  await publicPage.getByText("2.5 h").waitFor();
  await publicPage.goto(`${origin}${tablePath}`);
  await publicPage.getByText("2 sessions that day").waitFor();
  assert(await publicPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));

  await visitor.goto(`${origin}/?feed=seguindo`);
  await visitor.getByRole("heading", { name: "Your activity feed" }).waitFor();
  await visitor.goto(`${origin}/jogadores/${players[0]}`);
  await visitor.getByRole("button", { name: "Follow", exact: true }).click();
  await visitor.getByRole("button", { name: "Following", exact: true }).waitFor();
  await visitor.goto(`${origin}/?feed=seguindo`);
  await visitor.getByText("2 sessions that day").waitFor();
  await visitor.goto(`${origin}${tablePath}`);
  await visitor.getByRole("button", { name: "Favorite", exact: true }).click();
  await visitor.getByRole("button", { name: "Favorited", exact: true }).waitFor();
  await visitor.goto(`${origin}/jogadores/${players[0]}`);
  await visitor.getByRole("button", { name: "Following", exact: true }).click();
  await visitor.getByRole("button", { name: "Follow", exact: true }).waitFor();
  await visitor.goto(`${origin}/?feed=seguindo`);
  await visitor.getByText("2 sessions that day").waitFor();

  await visitor.goto(`${origin}${link}`);
  await visitor.getByRole("button", { name: "Like" }).click();
  await visitor.locator('button[aria-label="Like"][aria-pressed="true"]').waitFor();
  await visitor.getByLabel("Your comment").fill("Great table!");
  await visitor.getByRole("button", { name: "Post comment", exact: true }).click();
  await visitor.getByText("Great table!").waitFor();
  await publicPage.goto(`${origin}${link}`);
  await publicPage.getByText("Great table!").waitFor();

  await author.goto(`${origin}/perfil`);
  await author.getByLabel("Share activity automatically in the feed").uncheck();
  await author.getByRole("button", { name: "Save profile" }).click();
  await author.getByText("Profile saved.").waitFor();
  await publicPage.goto(`${origin}${link}`);
  await publicPage.getByRole("heading", { name: "Page unavailable" }).waitFor();
  await verify(await send(publicContext, "sessions", { ...play, id: randomUUID() }, device.token), 201);
  assert.equal((await db`select count from activities where id = ${records[0].id}`)[0].count, 2);
  assert.equal((await db`select count(*)::int from game_sessions where player_id = ${players[0]}`)[0].count, 3);
  await verify(await publicContext.request.delete(`${origin}/api/launcher/me`, {
    headers: { Authorization: `Bearer ${device.token}` },
  }), 204);
  await verify(await send(publicContext, "token", { proof }), 410);
  await verify(await send(publicContext, "sessions", { ...play, id: randomUUID() }, device.token), 401);
  console.log("Passed: language default and persistence, pairing and revocation, session retries and grouping, public profiles and tables, follows, favorites, reactions, comments, Steam playtime, privacy, and mobile layout.");
} finally {
  await browser?.close();
  if (insertedPlayers) await db`delete from players where id in ${db(players)}`;
  await db.end();
}
