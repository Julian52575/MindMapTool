# `just up`: no Google Drive sign-in although `.env` sets the client ID

**Error:** the app in the dev container runs on the local cache only; the
Drive sign-in never appears. `import.meta.env` in the served `src/config.ts`
has no `VITE_GOOGLE_*` keys.

**Occurrences:** 2026-12-12 (WSL2, first local test of the Drive integration).

**Cause:** the `VITE_GOOGLE_*` settings live in the repository root `.env`.
Vite loads `.env` only from its own root (`frontend/`, mounted at `/app`),
and `docker-compose.yml` did not pass the variables into the container. The
release image had the same gap: `frontend/Dockerfile` took no build args.

**Solution:** `docker-compose.yml` loads the root `.env` into the container
with `env_file:` (Vite also reads `VITE_*` from the process environment), and
`frontend/Dockerfile` takes them as build args that `just image` passes from
`.env`. A changed `.env` needs `just up -d` again to recreate the container.

Also check the values: `VITE_GOOGLE_API_KEY` is an API key (`AIza…`), never
the OAuth client secret (`GOCSPX-…`); `VITE_GOOGLE_APP_ID` is the numeric
project number, not the project ID.
