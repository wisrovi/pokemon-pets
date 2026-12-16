-- D1 Schema for wPokemon Team Multiplayer (Quota-Safe)

CREATE TABLE IF NOT EXISTS teams (
    code TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    owner_id TEXT NOT NULL,
    is_public INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS trainers (
    id TEXT PRIMARY KEY,
    team_code TEXT NOT NULL,
    display_name TEXT NOT NULL,
    token_hash TEXT NOT NULL,
    raid_stars INTEGER NOT NULL DEFAULT 0,
    defense_medals INTEGER NOT NULL DEFAULT 0,
    code_score INTEGER NOT NULL DEFAULT 0,
    cloud_save_json TEXT,
    updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_trainers_team ON trainers(team_code);

CREATE TABLE IF NOT EXISTS raids (
    id TEXT PRIMARY KEY,
    team_code TEXT NOT NULL,
    attacker_id TEXT NOT NULL,
    attacker_name TEXT NOT NULL,
    defender_id TEXT NOT NULL,
    defender_name TEXT NOT NULL,
    raider_specie TEXT NOT NULL,
    raider_name TEXT NOT NULL,
    raider_power INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    winner_id TEXT,
    summary TEXT,
    created_at INTEGER NOT NULL,
    resolved_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_raids_defender_status ON raids(defender_id, status);
CREATE INDEX IF NOT EXISTS idx_raids_team ON raids(team_code, created_at);

CREATE TABLE IF NOT EXISTS team_bosses (
    team_code TEXT NOT NULL,
    week_key TEXT NOT NULL,
    boss_specie TEXT NOT NULL,
    boss_name TEXT NOT NULL,
    hp INTEGER NOT NULL,
    max_hp INTEGER NOT NULL,
    defeated_count INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (team_code, week_key)
);

CREATE TABLE IF NOT EXISTS team_missions (
    team_code TEXT NOT NULL,
    week_key TEXT NOT NULL,
    goal_commits INTEGER NOT NULL DEFAULT 25,
    progress_commits INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (team_code, week_key)
);

CREATE TABLE IF NOT EXISTS tournaments (
    team_code TEXT NOT NULL,
    day_key TEXT NOT NULL,
    winner_id TEXT NOT NULL,
    winner_name TEXT NOT NULL,
    summary TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (team_code, day_key)
);

CREATE TABLE IF NOT EXISTS rate_limits (
    trainer_id TEXT NOT NULL,
    day_key TEXT NOT NULL,
    event_count INTEGER NOT NULL DEFAULT 0,
    last_raid_at INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (trainer_id, day_key)
);
