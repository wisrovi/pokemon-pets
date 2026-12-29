#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

docker run --rm \
  -v "${SCRIPT_DIR}:/app" \
  -w /app \
  python:3.12-slim \
  bash -c "pip install --no-cache-dir -q fastmcp pytest pytest-cov && PYTHONPATH=src pytest --cov=wpokemon --cov-report=term-missing -v"
