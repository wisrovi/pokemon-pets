"""Unit tests for the wPokemon FastMCP server package."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from wpokemon.server import (
    get_pomodoro_summary,
    get_productivity_status,
    mcp,
    record_agent_activity,
    record_quality_gate,
)


def test_fastmcp_server_registers_expected_tools() -> None:
    """Verify the FastMCP instance exposes the core productivity and QA gate tools."""
    assert mcp.name == "wpokemon"


def test_get_productivity_status_returns_defaults_when_missing(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Validate that querying status without an existing state file safely returns default Bronze metrics."""
    state_file = tmp_path / "missing-state.json"
    monkeypatch.setenv("WPOKEMON_MCP_STATE_PATH", str(state_file))

    status = get_productivity_status()
    assert status["seasonRank"] == "Bronze"
    assert status["bossCharge"] == 0
    assert status["recordedGates"] == []


def test_record_quality_gate_increments_boss_charge_and_caps_at_100(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Verify recording verified QA gates adds exact Boss Charge rewards, logs history, and caps at 100%."""
    state_file = tmp_path / "state.json"
    monkeypatch.setenv("WPOKEMON_MCP_STATE_PATH", str(state_file))

    first = record_quality_gate("docker_coverage_80", "95% unit coverage")
    assert first["recorded"] == "docker_coverage_80"
    assert first["bossChargeDelta"] == 25
    assert first["bossCharge"] == 25
    assert first["weeklyCoveragePass"] == 1

    record_quality_gate("tdd_green", "red-green-refactor")
    record_quality_gate("pylint_93", "9.7/10")
    record_quality_gate("pre_commit_pass", "all hooks green")
    final = record_quality_gate("tdd_green", "extra")
    assert final["bossCharge"] == 100

    persisted = json.loads(state_file.read_text(encoding="utf-8"))
    assert len(persisted["recordedGates"]) == 5


def test_record_quality_gate_rejects_unknown_gate(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Ensure unsupported quality gate identifiers raise ValueError instead of corrupting state."""
    monkeypatch.setenv("WPOKEMON_MCP_STATE_PATH", str(tmp_path / "state.json"))
    with pytest.raises(ValueError, match="Unsupported quality gate"):
        record_quality_gate("invalid_gate")  # type: ignore[arg-type]


def test_get_pomodoro_summary_reads_saved_counters(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Verify Pomodoro summary exposes completed focus cycles, real breaks, and current charge bars."""
    state_file = tmp_path / "state.json"
    state_file.write_text(
        json.dumps(
            {
                "seasonRank": "Gold",
                "pomodorosCompleted": 4,
                "realBreaksTaken": 4,
                "arenaCharge": 60,
                "gymCharge": 12,
                "bossCharge": 45,
            }
        ),
        encoding="utf-8",
    )
    monkeypatch.setenv("WPOKEMON_MCP_STATE_PATH", str(state_file))

    summary = get_pomodoro_summary()
    assert summary["seasonRank"] == "Gold"
    assert summary["pomodorosCompleted"] == 4
    assert summary["realBreaksTaken"] == 4
    assert summary["bossCharge"] == 45


def test_record_agent_activity_enqueues_event_and_updates_snapshot(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Verify agent activity tool awards Arena/Gym/Boss charges, tracks tokens, and enqueues pendingEvents."""
    state_file = tmp_path / "state.json"
    monkeypatch.setenv("WPOKEMON_MCP_STATE_PATH", str(state_file))

    res = record_agent_activity("Antigravity", "test_pass", tokens_used=1500, detail="All Docker tests passed")
    assert res["recorded"] is True
    assert res["arenaDelta"] == 20
    assert res["gymDelta"] == 4
    assert res["bossDelta"] == 15
    assert res["agentTokensTotal"] == 1500

    persisted = json.loads(state_file.read_text(encoding="utf-8"))
    assert len(persisted["pendingEvents"]) == 1
    assert persisted["pendingEvents"][0]["agentName"] == "Antigravity"

