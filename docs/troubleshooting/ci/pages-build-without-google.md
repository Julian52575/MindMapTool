# GitHub Pages: the deployed app says Google Drive is unavailable

**Error:** the workflow passes and deploys, but the live site shows
"Google Drive unavailable"; the bundle contains no client ID although the
`VITE_GOOGLE_*` repository variables are set.

**Occurrences:** 2026-12-12 (first deploy).

**Cause:** the variables were set as `env:` on the `just check` step, but the
first `nix develop` in the job runs the flake's `shellHook`, which creates
`.env` from `.env.example` (empty values) and sources it with `set -a`,
overwriting them. Locally a filled-in `.env` hides the problem.

A second cause hid behind the first: `just check` runs `build`, then `e2e`,
whose Playwright web server rebuilt the app into the same `dist/` with a
dummy client (`e2e-client.apps.googleusercontent.com`). The workflow then
uploaded that test build.

**Solution:** the workflow writes `.env` from the repository variables before
the first `nix develop`; the `shellHook` keeps that file and only appends the
keys it lacks from `.env.example`. Playwright builds into its own
`dist-e2e/`, so `dist/` stays the real build.

**Check:** after `just check`, `dist/assets/*.js` contains the real client ID
and no `e2e-client`.
