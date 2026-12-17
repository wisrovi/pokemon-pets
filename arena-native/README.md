# wPokemon Native Arena Binary (`arena-native`)

Lightweight standalone Go binary for Linux and Windows that serves as wPokemon's decoupled external Battle Arena (`http://127.0.0.1:47840`), keeping VS Code's Terminal completely uninterrupted.

## Key Technologies and Libraries
- **Go 1.22 (`net/http`, `encoding/json`, `sync`)**: Zero-dependency static binaries for Linux (`amd64`) and Windows (`amd64`).
- **Docker (`golang:1.22-alpine`)**: Reproducible unit test execution and cross-compilation.

## Running Tests & Building Binaries (Docker)
```bash
chmod +x run_tests_docker.sh
./run_tests_docker.sh
```
This runs `go test -v ./...` and produces:
- `wpokemon-arena-linux-x64`
- `wpokemon-arena-win-x64.exe`
