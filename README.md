# Mind Map Tool

A frontend-only web app to build mind maps, store them in your own Google
Drive and learn from them node by node. Hosted on GitHub Pages.

Stack: React 19, TypeScript, Vite, Zustand, Vitest, Playwright, oxlint,
Nix dev shell, `just`, Docker. See [CONTRIBUTING.md](CONTRIBUTING.md) and the
draft [specifications](docs/Specifications.md).

```bash
nix develop      # dev shell, .env, git hooks
just install
just dev         # http://localhost:3000
just check       # everything that must pass before a commit lands on main
```

## Google Drive

Drive sign-in needs an OAuth client of type *Web application* in a Google
Cloud project with the Drive API (and, for importing maps made elsewhere, the
Picker API) enabled. The app uses the browser token flow with the
`drive.file` scope only: it needs the **client ID**, never the client secret.

| Variable | Value |
| -------- | ----- |
| `VITE_GOOGLE_CLIENT_ID` | the OAuth client ID |
| `VITE_GOOGLE_API_KEY` | an API key restricted to the Picker API and your origins (Picker only) |
| `VITE_GOOGLE_APP_ID` | the project number (the digits before the `-` in the client ID) |

Locally they go in `.env`. For GitHub Pages they are **repository variables**
(Settings → Secrets and variables → Actions → Variables), read by the build in
`.github/workflows/pages.yml`: they end up in the public bundle, so they are
not secrets. Add `http://localhost:3000` and `http://127.0.0.1:4173` to the
client's authorised JavaScript origins to sign in from `just dev` or
`vite preview`. Without a client ID the app runs on the local cache only.
