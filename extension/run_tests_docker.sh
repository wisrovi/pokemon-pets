#!/usr/bin/env bash
set -euo pipefail

# Runs TypeScript compilation, ESLint, webview JS syntax checks, and Vitest
# unit tests (+ optional coverage) inside an isolated Node 22 Docker container.
IMAGE="${NODE_DOCKER_IMAGE:-node:22-slim}"
WITH_COVERAGE="${1:-}"

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"

docker run --rm \
  -v "$REPO_ROOT:/workspace" \
  -w /workspace/extension \
  "$IMAGE" \
  bash -lc '
    set -euo pipefail
    if [ ! -d node_modules ]; then
      npm ci --ignore-scripts
    fi
    node --check media/main.js
    node --check media/core/runtime.js
    node --check media/core/navigation.js
    node --check media/characters/pets.js
    node --check media/decoration/object.js
    node --check media/decoration/presets.js
    ./node_modules/.bin/tsc -p ./
    ./node_modules/.bin/eslint src --ext ts
    if [ "'"$WITH_COVERAGE"'" = "--coverage" ]; then
      ./node_modules/.bin/vitest run --coverage
    else
      ./node_modules/.bin/vitest run
    fi
  '
