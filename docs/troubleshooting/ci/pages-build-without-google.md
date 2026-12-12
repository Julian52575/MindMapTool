# GitHub Pages: the deployed app says Google Drive is unavailable

**Error:** the workflow passes and deploys, but the live site shows
"Google Drive unavailable"; the bundle contains no client ID although the
`VITE_GOOGLE_*` repository variables are set.

**Occurrences:** 2026-12-12 (first deploy).

**Cause:** the variables were set as `env:` on the `just check` step, but the
first `nix develop` in the job runs the flake's `shellHook`, which creates
`.env` from `.env.example` (empty values) and sources it with `set -a`,
overwriting them. Locally a filled-in `.env` hides the problem.

**Solution:** the workflow writes `.env` from the repository variables before
the first `nix develop`; the `shellHook` keeps that file and only appends the
keys it lacks from `.env.example`.
