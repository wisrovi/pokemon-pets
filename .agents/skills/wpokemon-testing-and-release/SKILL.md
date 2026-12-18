---
name: wpokemon-testing-and-release
description: Mandatory Docker unit testing, VSIX packaging, multi-instance code-server verification via chrome-devtools MCP, local VS Code install, and Marketplace release procedure.
---

# wPokemon Testing & Release Procedure

## 1. Docker Unit Tests (Mandatory)
```bash
./extension/run_tests_docker.sh
```
All 29 test files (`946` tests) must pass inside Docker before packaging.

## 2. Package VSIX
Bare `npm` resolves the parent home directory if not prefixed; always use the temporary wrapper:
```bash
cd extension && rm -rf out/ && mkdir -p /tmp/vsce_bin
printf '#!/bin/bash\nexec /home/william.rodriguez/.nvm/versions/node/v22.20.0/bin/npm --prefix /home/william.rodriguez/Documents/pokemon-pets/extension "$@"\n' > /tmp/vsce_bin/npm
chmod +x /tmp/vsce_bin/npm
yes | PATH="/tmp/vsce_bin:$PATH" vsce package --no-git-tag-version --allow-missing-repository --no-dependencies -o ../wpokemon-<version>.vsix
rm -rf /tmp/vsce_bin
```

## 3. Deploy to `code-server`s & Local VS Code
```bash
for c in code-server-code-server-1-1 code-server-2 code-server-3; do
  docker cp wpokemon-<version>.vsix $c:/tmp/wpokemon-<version>.vsix
  docker exec $c code-server --install-extension /tmp/wpokemon-<version>.vsix --force
  docker restart $c
done
code --install-extension wpokemon-<version>.vsix --force
```
Verify live in `chrome-devtools` MCP (`http://localhost:18001`, `18002`, `18003`) with `0` `wpipe.wpokemon` JS console errors.

## 4. Publish Update to Visual Studio Marketplace
1. Bump `"version"` in `package.json` (Marketplace rejects duplicate version numbers).
2. Repackage `wpokemon-<version>.vsix`.
3. Upload via `https://marketplace.visualstudio.com/manage/publishers/wpipe` (`More Actions... -> Update` on `wPokemon`, or `vsce publish` when `VSCE_PAT` is set).

## 5. Git Commit & Push
- Commit **one file per commit** with `[TAG] English message`.
- Push using `gh` credential helper:
```bash
git -c credential.helper='!gh auth git-credential' push https://github.com/wisrovi/pokemon-pets.git main
```
