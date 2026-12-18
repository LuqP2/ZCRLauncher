# ZCRLauncher

An unofficial community companion for Zaccaria Pinball. The Windows launcher opens tables through Steam and syncs completed sessions to a website with a community feed, public player profiles, and table pages. English is the default. Choose **Português** in the website or launcher to switch to Brazilian Portuguese.

## Run the website

Use Node.js 22 or later, npm, and a dedicated PostgreSQL 13 or later database.

```powershell
npm ci
Copy-Item .env.example .env.local
# Set DATABASE_URL, APP_ORIGIN, and STEAM_WEB_API_KEY in .env.local
npm run db:migrate
npm run dev
```

Open [localhost:3000](http://localhost:3000). PostgreSQL powers sign-in, profiles, launcher pairing, and the feed. The table catalog is available before the database is configured. Set a server-side [Steam Web API key](https://steamcommunity.com/dev/apikey) to import names, avatars, playtime, and achievements. For a public deployment, use the website's HTTPS origin as `APP_ORIGIN` and package the launcher with that same origin.

`STEAM_ACHIEVEMENTS_ENABLED` defaults to false pending live Steam validation. Once enabled, the first successful import establishes the profile's starting total. Signing in and syncing sessions trigger subsequent checks.

## Windows launcher

With PowerShell 7 and the .NET 8 SDK:

```powershell
dotnet run --project launcher/ZaccariaClube.csproj
# Or build the self-contained Windows x64 ZIP for the beta
./scripts/publish-launcher.ps1 -ServerUrl https://zaccaria.example.com
```

The ZIP is written to `dist/zaccaria-clube-win-x64.zip`. Host it at a URL testers can access and set `LAUNCHER_DOWNLOAD_URL` to that URL. Extract the ZIP before opening `ZaccariaClube.exe`. Omit `-ServerUrl` for local development. With Steam and Zaccaria Pinball installed, open the launcher, choose **Link Steam**, and enter the displayed code in your browser.

The launcher stores pending sessions in SQLite by account and server origin. It retries when the connection returns. Duration measures how long the game process ran, including menus or pauses. Each session records the table selected at launch.

## Run a closed beta

1. Set `BETA_INVITE_ONLY=true` and add participants' SteamID64 numbers. Anyone with a link can still view profiles that participants choose to publish.

   ```powershell
   npm run beta -- invite <SteamID64>
   npm run beta -- report <YYYY-MM-DD>
   ```

2. First test with two accounts and a standard Steam installation. The first account publishes its profile, enables activity sharing, launches Time Machine, and closes the game. The second opens the profile in a private browser window, signs in, follows the player, favorites the table, and reacts and comments.
3. Repeat after disconnecting the launcher after pairing. Verify that each session syncs once and that same-day sessions for the same table share one card. Turn off activity sharing and verify that the card and its direct link disappear from public view. Check that unavailable Steam playtime stays hidden.
4. Over two weeks, track how many participants generate activity, revisit the feed on different days, and interact with another account. The report counts participants from the date supplied.

## Local verification

```powershell
npm run typecheck
npm run build
dotnet run --project tests/launcher/ZaccariaClube.Smoke.csproj -c Release
```

For the browser test, migrate a dedicated local test database and run the site against it. Set `SMOKE_DATABASE_URL` to that database, `SMOKE_ORIGIN` to the site's origin, and `SMOKE_BROWSER` to the Chrome or Edge executable. Run `npm run test:smoke`. The test creates two synthetic accounts and cleans them up afterward. The launcher test uses a simulated game process and its own SQLite queue. Set `SMOKE_LAUNCHER_FIXTURE` to the path of `ZaccariaClube.Smoke.exe` to use a session captured from that process in the browser test.

## Cover image

The [cover image](public/pinball-hero.webp) was generated with ImageGen and converted to WebP using this prompt.

> Use case: photorealistic-natural. Asset: wide hero photograph for an editorial pinball community website. Original fictional pinball playfield, candid macro photograph looking diagonally down at a real chrome pinball and its wooden, ivory and dark burgundy arcade playfield. Mechanical red bumpers, brushed metal rails and a few warm glowing inserts, natural vintage arcade ambience and tactile materials. Arrange visual interest on the right; keep the left third of frame very dark burgundy shadow for applying white HTML typography later. Strong deep wine and amber palette. Panoramic landscape layout that also permits vertical cropping. No words, no logos, no people, no actual game art.
