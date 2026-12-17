#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
docker run --rm -v "$(pwd)":/app -w /app golang:1.22-alpine sh -c '
  go test -v ./... &&
  CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -ldflags="-s -w" -o wpokemon-arena-linux-x64 . &&
  CGO_ENABLED=0 GOOS=windows GOARCH=amd64 go build -ldflags="-s -w" -o wpokemon-arena-win-x64.exe .
'
ls -lh wpokemon-arena-linux-x64 wpokemon-arena-win-x64.exe
