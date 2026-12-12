# `just up`: Vite cannot resolve a package that is in package.json

**Error:** after `just up`, the dev container's logs repeat
`Failed to resolve import "zustand" from "src/editor/store.ts". Does the file exist?`
(and the same for other new packages); the page stays blank.

**Occurrences:** 2026-12-11 (WSL2, after the editor commit added zustand,
three, @react-three/fiber and @react-three/drei).

**Cause:** `node_modules` lives in the named volume `frontend-node-modules`.
Docker fills a named volume from the image only when the volume is created,
so a volume made before the dependencies changed keeps the old packages,
whatever the rebuilt image holds.

**Solution:** `just rebuild` (recreates the volume). Since then the dev
container prevents it: `Dev.Dockerfile` records the lockfile's checksum in
`node_modules/.lock-sha`, and on start runs `npm ci` when the bind-mounted
`package-lock.json` no longer matches it.
