# `nix develop` fails before the first commit

**Error:** `nix develop` (and `nix flake check`, so `just check`) stops with
`Path 'flake.nix' in the repository "…/MindMapTool" is not tracked by Git`.

**Occurrences:** 2026-12-13 (WSL2, fresh clone of the scaffold, no commit yet).

**Cause:** a flake inside a git repository only sees files git tracks. Before
the first commit `flake.nix`, `flake.lock` and `nix/` are untracked, so Nix
refuses to evaluate the flake.

**Solution:** track the files (`git add flake.nix flake.lock nix/`, or make the
first commit). To run the end-to-end tests meanwhile, fetch the pinned
browsers straight from the cache and point Playwright at them:

```bash
rev=$(python3 -c "import json;print(json.load(open('flake.lock'))['nodes']['nixpkgs-unstable']['locked']['rev'])")
export PLAYWRIGHT_BROWSERS_PATH=$(nix build --no-link --print-out-paths "github:NixOS/nixpkgs/$rev#playwright-driver.browsers")
export PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=true
just e2e
```
