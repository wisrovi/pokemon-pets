# wPokemon FastMCP Server (`wpokemon`)

[![PyPI version](https://img.shields.io/pypi/v/wpokemon.svg)](https://pypi.org/project/wpokemon/)
[![Python 3.10+](https://img.shields.io/pypi/pyversions/wpokemon.svg)](https://pypi.org/project/wpokemon/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

Official **FastMCP** server in Python for the **[wPokemon VS Code Extension](https://marketplace.visualstudio.com/items?itemName=wpipe.wpokemon)** ecosystem. It enables AI coding assistants, CI/CD pipelines, and local developer workflows to query passive developer productivity metrics and record verified engineering quality gates that power **Boss Raid 2.0**.

> 🌐 **Official Website & Interactive Showcase:** [https://wisrovi.github.io/pokemon-pets/](https://wisrovi.github.io/pokemon-pets/)  
> 💻 **VS Code Marketplace:** [wpipe.wpokemon](https://marketplace.visualstudio.com/items?itemName=wpipe.wpokemon)  
> 📦 **Source Repository:** [github.com/wisrovi/pokemon-pets](https://github.com/wisrovi/pokemon-pets)

---

## Key Technologies and Libraries

- **FastMCP (`fastmcp >= 2.0.0`)**: Pythonic Model Context Protocol (MCP) server framework providing typed stdio tool registration and JSON-RPC 2.0 transport.
- **Python 3.10+**: Standard library (`json`, `pathlib`, `datetime`, `os`, `typing`) for atomic state file reads/writes without external runtime bloat.
- **Pytest & pytest-cov**: Containerized unit test suite verifying schema defaults, quality-gate charging caps, and Pomodoro telemetry.
- **Docker**: Reproducible test execution environment via `./run_tests_docker.sh`.

---

## Installation

```bash
pip install wpokemon
```

Or run directly with `uvx`:

```bash
uvx wpokemon
```

---

## Client Configuration (MCP Stdio)

Add `wpokemon` to your MCP client configuration (Claude Desktop, Cursor, Windsurf, or Antigravity):

```json
{
  "mcpServers": {
    "wpokemon": {
      "command": "wpokemon",
      "args": [],
      "env": {
        "WPOKEMON_MCP_STATE_PATH": "~/.wpokemon-mcp-state.json"
      }
    }
  }
}
```

You can also invoke it as `wpokemon-mcp`.

---

## Available MCP Tools

### 1. `get_productivity_status()`
Returns the developer's current passive productivity snapshot shared with the wPokemon VS Code extension.

**Example Output:**
```json
{
  "seasonRank": "Gold",
  "bugHunterStreak": 4,
  "arenaCharge": 85,
  "gymCharge": 16,
  "bossCharge": 45,
  "weeklyCommits": 19,
  "weeklyCoveragePass": 3,
  "pomodorosCompleted": 6,
  "realBreaksTaken": 5,
  "recordedGates": []
}
```

### 2. `record_quality_gate(gate, detail="")`
Records a verified engineering quality gate to charge **Boss Raid 2.0** (up to `100%`). Routine commits or file saves do **not** charge the Boss — only verifiable quality milestones:

| `gate` Value | Boss Charge Delta | Typical Trigger |
| --- | --- | --- |
| `docker_coverage_80` | `+25` | Docker test suite passed with `> 80%` coverage |
| `tdd_green` | `+25` | Clean TDD cycle / verified green test refactor |
| `pylint_93` | `+20` | Linter / static analysis score `>= 9.3` |
| `pre_commit_pass` | `+20` | All `pre-commit` hooks passed cleanly |

**Example Output:**
```json
{
  "recorded": "docker_coverage_80",
  "bossChargeDelta": 25,
  "bossCharge": 70,
  "weeklyCoveragePass": 4
}
```

### 3. `get_pomodoro_summary()`
Returns completed Smart Pomodoro focus cycles, respected breaks, and current Arena/Gym/Boss charge readiness.

---

## Environment Variables

- `WPOKEMON_MCP_STATE_PATH`: Optional custom path to the JSON state file (defaults to `~/.wpokemon-mcp-state.json`).

---

## Running Unit Tests (Docker)

All unit tests run inside a clean Python 3.12 Docker container with `pytest` and `pytest-cov`:

```bash
./run_tests_docker.sh
```

---

## Cross-Links

- **Main Website & Documentation:** [https://wisrovi.github.io/pokemon-pets/](https://wisrovi.github.io/pokemon-pets/)
- **VS Code Extension (`wpipe.wpokemon`):** [https://marketplace.visualstudio.com/items?itemName=wpipe.wpokemon](https://marketplace.visualstudio.com/items?itemName=wpipe.wpokemon)
- **GitHub Repository:** [https://github.com/wisrovi/pokemon-pets](https://github.com/wisrovi/pokemon-pets)
