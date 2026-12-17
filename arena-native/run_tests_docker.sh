#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

if [ ! -f embed_overlay.bin ]; then
  touch embed_overlay.bin
fi
if ! docker image inspect wpokemon-arena-builder:latest >/dev/null 2>&1; then
  docker build -t wpokemon-arena-builder:latest -f Dockerfile.builder .
fi

HOST_UID="$(id -u)"
HOST_GID="$(id -g)"

docker run --rm -e HOST_UID="$HOST_UID" -e HOST_GID="$HOST_GID" -v "$(pwd)":/app -w /app wpokemon-arena-builder:latest bash -c '
  go mod tidy &&
  go test -v . ./types &&
  xvfb-run -a go test -v ./cmd/overlay &&
  CGO_ENABLED=1 GOOS=linux GOARCH=amd64 go build -ldflags="-s -w" -o embed_overlay.bin ./cmd/overlay &&
  CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -ldflags="-s -w" -o wpokemon-arena-linux-x64 . &&
  CGO_ENABLED=0 GOOS=windows GOARCH=amd64 go build -ldflags="-s -w" -o embed_overlay.bin ./cmd/overlay &&
  CGO_ENABLED=0 GOOS=windows GOARCH=amd64 go build -ldflags="-s -w" -o wpokemon-arena-win-x64.exe . &&
  : > embed_overlay.bin &&
  chown "$HOST_UID:$HOST_GID" embed_overlay.bin wpokemon-arena-linux-x64 wpokemon-arena-win-x64.exe go.sum
'
ls -lh wpokemon-arena-linux-x64 wpokemon-arena-win-x64.exe
