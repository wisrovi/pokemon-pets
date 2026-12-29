"""FastMCP server exposing wPokemon passive productivity and Boss Raid 2.0 quality gates."""

from __future__ import annotations

import json
import os
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Literal

from fastmcp import FastMCP

QualityGateEvent = Literal[
    "docker_coverage_80",
    "pylint_93",
    "pre_commit_pass",
    "tdd_green",
]

AgentActionType = Literal[
    "turn_completed",
    "code_edit",
    "test_pass",
    "commit",
    "research",
]

AGENT_ACTION_REWARDS: dict[str, tuple[int, int, int]] = {
    # action_type: (arena_delta, gym_delta, boss_delta)
    "turn_completed": (12, 2, 0),
    "code_edit": (10, 2, 0),
    "test_pass": (20, 4, 15),
    "commit": (20, 4, 0),
    "research": (8, 2, 0),
}

BOSS_GATE_CHARGE: dict[str, int] = {
    "docker_coverage_80": 25,
    "tdd_green": 25,
    "pylint_93": 20,
    "pre_commit_pass": 20,
}

DEFAULT_SNAPSHOT: dict[str, Any] = {
    "seasonRank": "Bronze",
    "bugHunterStreak": 0,
    "arenaCharge": 0,
    "gymCharge": 0,
    "bossCharge": 0,
    "weeklyCommits": 0,
    "weeklyCoveragePass": 0,
    "agentTokensTotal": 0,
    "pomodorosCompleted": 0,
    "realBreaksTaken": 0,
    "recordedGates": [],
    "pendingEvents": [],
}

mcp = FastMCP("wpokemon")


def get_state_path() -> Path:
    """Resolve the shared JSON state path used by the VS Code extension and MCP server."""
    custom = os.environ.get("WPOKEMON_MCP_STATE_PATH", "").strip()
    if custom:
        return Path(custom).expanduser()
    return Path.home() / ".wpokemon-mcp-state.json"


def read_snapshot(state_path: Path | None = None) -> dict[str, Any]:
    """Read the current productivity snapshot safely, falling back to defaults."""
    target = state_path or get_state_path()
    try:
        if not target.exists():
            return {**DEFAULT_SNAPSHOT, "recordedGates": []}
        data = json.loads(target.read_text(encoding="utf-8"))
        if not isinstance(data, dict):
            return {**DEFAULT_SNAPSHOT, "recordedGates": []}
        merged = {**DEFAULT_SNAPSHOT, **data}
        if not isinstance(merged.get("recordedGates"), list):
            merged["recordedGates"] = []
        return merged
    except (OSError, json.JSONDecodeError):
        return {**DEFAULT_SNAPSHOT, "recordedGates": []}


def write_snapshot(snapshot: dict[str, Any], state_path: Path | None = None) -> None:
    """Persist the updated productivity snapshot atomically."""
    target = state_path or get_state_path()
    target.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = target.with_suffix(".tmp")
    tmp_path.write_text(json.dumps(snapshot, indent=2), encoding="utf-8")
    tmp_path.replace(target)


@mcp.tool()
def get_productivity_status() -> dict[str, Any]:
    """Return current wPokemon Season Rank, Bug Hunter Streak, and Arena/Gym/Boss charges."""
    return read_snapshot()


@mcp.tool()
def record_quality_gate(gate: QualityGateEvent, detail: str = "") -> dict[str, Any]:
    """Record a verified engineering quality gate to charge wPokemon Boss Raid 2.0."""
    if gate not in BOSS_GATE_CHARGE:
        raise ValueError(f"Unsupported quality gate: {gate}")

    snapshot = read_snapshot()
    delta = BOSS_GATE_CHARGE[gate]
    snapshot["bossCharge"] = min(100, int(snapshot.get("bossCharge", 0)) + delta)
    if gate == "docker_coverage_80":
        snapshot["weeklyCoveragePass"] = int(snapshot.get("weeklyCoveragePass", 0)) + 1

    gates = list(snapshot.get("recordedGates", []))
    gates.append(
        {
            "gate": gate,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "detail": detail[:120] if detail else "",
        }
    )
    snapshot["recordedGates"] = gates[-50:]
    pending = list(snapshot.get("pendingEvents", []))
    pending.append(
        {
            "id": str(uuid.uuid4()),
            "type": "quality_gate",
            "gate": gate,
            "arenaDelta": 25,
            "gymDelta": 5,
            "bossDelta": delta,
            "commitsDelta": 0,
            "tokensUsed": 0,
            "detail": detail[:120] if detail else "",
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
    )
    snapshot["pendingEvents"] = pending[-100:]
    write_snapshot(snapshot)
    return {
        "recorded": gate,
        "bossChargeDelta": delta,
        "bossCharge": snapshot["bossCharge"],
        "weeklyCoveragePass": snapshot["weeklyCoveragePass"],
    }


@mcp.tool()
def record_agent_activity(
    agent_name: str,
    action_type: AgentActionType = "turn_completed",
    tokens_used: int = 0,
    detail: str = "",
) -> dict[str, Any]:
    """Record AI agent work (Antigravity, Claude, Codex, Gemini) to grant wPokemon productivity charges."""
    if action_type not in AGENT_ACTION_REWARDS:
        raise ValueError(f"Unsupported agent action_type: {action_type}")

    arena_delta, gym_delta, boss_delta = AGENT_ACTION_REWARDS[action_type]
    safe_tokens = max(0, int(tokens_used))
    commits_delta = 1 if action_type == "commit" else 0

    snapshot = read_snapshot()
    snapshot["arenaCharge"] = min(200, int(snapshot.get("arenaCharge", 0)) + arena_delta)
    snapshot["gymCharge"] = min(100, int(snapshot.get("gymCharge", 0)) + gym_delta)
    snapshot["bossCharge"] = min(100, int(snapshot.get("bossCharge", 0)) + boss_delta)
    snapshot["weeklyCommits"] = int(snapshot.get("weeklyCommits", 0)) + commits_delta
    snapshot["agentTokensTotal"] = int(snapshot.get("agentTokensTotal", 0)) + safe_tokens

    pending = list(snapshot.get("pendingEvents", []))
    pending.append(
        {
            "id": str(uuid.uuid4()),
            "type": "agent_activity",
            "agentName": (agent_name or "ai-agent")[:40],
            "actionType": action_type,
            "arenaDelta": arena_delta,
            "gymDelta": gym_delta,
            "bossDelta": boss_delta,
            "commitsDelta": commits_delta,
            "tokensUsed": safe_tokens,
            "detail": detail[:120] if detail else "",
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
    )
    snapshot["pendingEvents"] = pending[-100:]
    write_snapshot(snapshot)
    return {
        "recorded": True,
        "agentName": agent_name,
        "actionType": action_type,
        "arenaDelta": arena_delta,
        "gymDelta": gym_delta,
        "bossDelta": boss_delta,
        "arenaCharge": snapshot["arenaCharge"],
        "gymCharge": snapshot["gymCharge"],
        "bossCharge": snapshot["bossCharge"],
        "agentTokensTotal": snapshot["agentTokensTotal"],
    }


@mcp.tool()
def get_pomodoro_summary() -> dict[str, Any]:
    """Return completed Pomodoro sessions, breaks respected, and active Boss/Arena readiness."""
    snapshot = read_snapshot()
    return {
        "seasonRank": snapshot.get("seasonRank", "Bronze"),
        "pomodorosCompleted": int(snapshot.get("pomodorosCompleted", 0)),
        "realBreaksTaken": int(snapshot.get("realBreaksTaken", 0)),
        "arenaCharge": int(snapshot.get("arenaCharge", 0)),
        "gymCharge": int(snapshot.get("gymCharge", 0)),
        "bossCharge": int(snapshot.get("bossCharge", 0)),
    }


def main() -> None:
    """CLI entrypoint running the FastMCP stdio server."""
    mcp.run()


if __name__ == "__main__":
    main()
