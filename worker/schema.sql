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

-- Controlled Longitudinal Productivity Study (Opt-in, Anonymized)
CREATE TABLE IF NOT EXISTS study_assignments (
    participant_id TEXT PRIMARY KEY,
    cohort TEXT NOT NULL DEFAULT 'AB',
    study_mode TEXT NOT NULL DEFAULT 'normal',
    phase INTEGER NOT NULL DEFAULT 1,
    target_active_days INTEGER NOT NULL DEFAULT 10,
    active_days_phase1 INTEGER NOT NULL DEFAULT 0,
    active_days_phase2 INTEGER NOT NULL DEFAULT 0,
    is_existing_user INTEGER NOT NULL DEFAULT 0,
    opted_out INTEGER NOT NULL DEFAULT 0,
    default_config_json TEXT NOT NULL DEFAULT '{}',
    enrolled_at INTEGER NOT NULL,
    switched_at INTEGER,
    completed_at INTEGER,
    updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS study_daily_metrics (
    participant_id TEXT NOT NULL,
    device_id TEXT NOT NULL,
    day_key TEXT NOT NULL,
    study_mode TEXT NOT NULL,
    cohort TEXT NOT NULL,
    commits_total INTEGER NOT NULL DEFAULT 0,
    conventional_commits INTEGER NOT NULL DEFAULT 0,
    pushes_total INTEGER NOT NULL DEFAULT 0,
    saves_count INTEGER NOT NULL DEFAULT 0,
    files_changed INTEGER NOT NULL DEFAULT 0,
    lines_changed INTEGER NOT NULL DEFAULT 0,
    tasks_passed INTEGER NOT NULL DEFAULT 0,
    tasks_failed INTEGER NOT NULL DEFAULT 0,
    errors_cleared INTEGER NOT NULL DEFAULT 0,
    flow_ticks INTEGER NOT NULL DEFAULT 0,
    active_ticks INTEGER NOT NULL DEFAULT 0,
    ai_estimated_tokens INTEGER NOT NULL DEFAULT 0,
    shadow_duels INTEGER NOT NULL DEFAULT 0,
    webview_open_seconds INTEGER NOT NULL DEFAULT 0,
    pylint_pass_count INTEGER NOT NULL DEFAULT 0,
    pylint_fail_count INTEGER NOT NULL DEFAULT 0,
    coverage_pass_count INTEGER NOT NULL DEFAULT 0,
    precommit_pass_count INTEGER NOT NULL DEFAULT 0,
    precommit_fail_count INTEGER NOT NULL DEFAULT 0,
    clean_refactors INTEGER NOT NULL DEFAULT 0,
    suppressions_removed INTEGER NOT NULL DEFAULT 0,
    is_active_day INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (participant_id, device_id, day_key, study_mode)
);

CREATE INDEX IF NOT EXISTS idx_study_metrics_day ON study_daily_metrics(day_key, study_mode);

CREATE TABLE IF NOT EXISTS team_boosts (
    team_code TEXT PRIMARY KEY,
    kind TEXT NOT NULL,
    patron_id TEXT NOT NULL,
    patron_name TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);
