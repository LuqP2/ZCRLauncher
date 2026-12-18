CREATE TABLE players (
  id text PRIMARY KEY,
  name text NOT NULL,
  avatar text,
  bio text NOT NULL DEFAULT '',
  accent text NOT NULL DEFAULT 'vinho',
  published boolean NOT NULL DEFAULT false,
  share_activity boolean NOT NULL DEFAULT false,
  show_hours boolean NOT NULL DEFAULT false,
  steam_minutes integer,
  achievements_checked_at timestamptz
);

CREATE TABLE beta_invites (
  steam_id text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE web_sessions (
  token_hash text PRIMARY KEY,
  player_id text NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  steam_nonce text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL
);

CREATE TABLE pairing_requests (
  code text PRIMARY KEY,
  proof_hash text NOT NULL UNIQUE,
  player_id text REFERENCES players(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);

CREATE TABLE devices (
  token_hash text PRIMARY KEY,
  player_id text NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE follows (
  follower_id text NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  target_id text NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  PRIMARY KEY(follower_id, target_id),
  CHECK(follower_id <> target_id)
);
CREATE INDEX follows_target_idx ON follows(target_id);

CREATE TABLE favorites (
  player_id text NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  table_slug text NOT NULL,
  PRIMARY KEY(player_id, table_slug)
);

CREATE TABLE game_sessions (
  player_id text NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  id uuid NOT NULL,
  table_slug text NOT NULL,
  started_at timestamptz NOT NULL,
  ended_at timestamptz NOT NULL,
  PRIMARY KEY(player_id, id),
  CHECK(ended_at > started_at)
);

CREATE TABLE activities (
  id uuid PRIMARY KEY,
  player_id text NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  table_slug text,
  event_key text NOT NULL,
  kind text NOT NULL CHECK(kind IN ('session', 'achievement')),
  name text,
  count integer NOT NULL DEFAULT 1,
  occurred_at timestamptz NOT NULL,
  UNIQUE(player_id, event_key)
);
CREATE INDEX activities_time_idx ON activities(occurred_at DESC);
CREATE INDEX activities_table_time_idx ON activities(table_slug, occurred_at DESC);

CREATE TABLE achievements (
  player_id text NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  steam_key text NOT NULL,
  name text NOT NULL,
  unlocked_at timestamptz,
  PRIMARY KEY(player_id, steam_key)
);

CREATE TABLE reactions (
  activity_id uuid NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
  player_id text NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(activity_id, player_id)
);

CREATE TABLE comments (
  id uuid PRIMARY KEY,
  activity_id uuid NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
  player_id text NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  body text NOT NULL CHECK(length(body) BETWEEN 1 AND 500),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX comments_activity_idx ON comments(activity_id, created_at);

CREATE TABLE visits (
  player_id text NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  visit_day date NOT NULL,
  PRIMARY KEY(player_id, visit_day)
);
