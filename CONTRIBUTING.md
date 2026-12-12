# Contributing

This is a solo project: work lands on `main` directly, without pull requests.
Read the [README](README.md) for the stack itself.

## Setup

1. `nix develop` (or `direnv allow`): creates `.env`, enables the git hooks.
2. `just install`, then `just dev` (host) or `just up -d` (Docker), and open
   <http://localhost:3000> (host) or <http://localhost:8000> (Docker).

Without Nix: `cp .env.example .env`, install `just`, Node.js 24 and Docker, and
run `git config core.hooksPath .githooks`.

## The chain

```mermaid
flowchart LR
    ISSUE["Issue (optional)"] --> WORK["Commit on main<br/>or a short-lived branch"]
    WORK -- "just check green" --> MAIN["main"]
```

### 1. Issues

- Track features, bugs, research and debt as GitHub issues when they are
  worth remembering; reference them in commits (`Refs #NNN`, `Closes #NNN`).
- **Never** report a vulnerability in a public issue; use a private security
  advisory.

### 2. Branches and commits

- Small changes are committed straight to `main`. For larger work, branch
  from `main` (`feat/import-json`, `42-fix-export-crash`), rebase it on
  `main`, then fast-forward `main` onto it (`git merge --ff-only`): history
  stays linear, never merge `main` into a branch.
- Commits are [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/#summary):
  `<type>[(scope)][!]: description`, lower-case description, no trailing
  period. Types: `feat fix docs style refactor perf test build ci chore revert`.
  [Cheatsheet](https://gist.github.com/qoomon/5dfcdf8eec66a051ecd85625518cfd13#commit-message-formats).
- The type tells what the next version would be: `fix` → patch, `feat` →
  minor, `!` or a `BREAKING CHANGE:` footer → major; other types don't release.
- Commits must be **signed off** (`git commit -s`) and **signed**. One-time
  SSH signing setup, then add the key on GitHub as a *Signing Key*
  ([docs](https://docs.github.com/en/authentication/managing-commit-signature-verification/about-commit-signature-verification)):

  ```bash
  git config --global gpg.format ssh
  git config --global user.signingkey ~/.ssh/id_ed25519.pub
  git config --global commit.gpgsign true
  ```

The `commit-msg` hook checks all of this locally (opt out of the signing part
with `git config hooks.requireSignature false`). `--no-verify` skips it: don't.

### 3. Before a commit lands on `main`

`just check` must pass. It runs:

| Recipe | Enforces |
| ------ | -------- |
| `just lint` | oxlint on `frontend/src`, warnings are errors |
| `just typecheck` | `tsc --noEmit`, strict mode |
| `just coverage` | Vitest + Testing Library (axe included), every test green, ≥ 90 % of lines in `model/ io/ render/ storage/` |
| `just build` | the production build succeeds |
| `just e2e` | Playwright in Chromium and Firefox on the production build: flows, PNG pixels, axe WCAG 2.2 AA |
| `just lint-shell` | shellcheck on `.githooks/` |
| `just lint-docker` | hadolint on every Dockerfile |
| `just lint-workflows` | actionlint and zizmor on `.github/workflows/` |
| `nix flake check --no-build` | the flake evaluates |

Also: tests and docs updated with the change, and AI-assisted changes
reviewed line by line.

## Tests

- Tests live next to the code they test: `Foo.tsx` → `Foo.test.tsx`.
- Pure logic (parsing, validating, transforming mind map files) gets unit
  tests; components are tested through what the user sees and does
  (Testing Library queries by role and label, not by class or test id).
- A bug fix starts with a test that reproduces it.
- `just coverage` writes a report to `frontend/coverage/`.
- Accessibility: render the component, then `await expectNoA11yViolations()`
  (`src/test/axe.ts`). Real-browser checks, colour contrast included, live in
  `frontend/e2e/accessibility.spec.ts`.
- End-to-end: `just e2e` (or `just e2e --project=firefox -g autosave`). The
  browsers come from the Nix shell (`PLAYWRIGHT_BROWSERS_PATH`), so run it
  inside `nix develop`.

## Tools in the dev shell

`node`/`npm` (Node.js 24), `just`, `jq`, `shellcheck`, `actionlint`, `zizmor`,
`lolcat` and the Playwright browsers, each pinned in its own `nix/<tool>.nix`.
`@playwright/test` in `frontend/package.json` must stay at the exact version
asserted in `nix/playwright.nix`. Docker is the host's root daemon, not part of the
shell.

## Troubleshooting

Record every incident under [`docs/troubleshooting/`](docs/troubleshooting/),
in a subfolder per area, one Markdown file per incident:

```
docs/troubleshooting/
├── docker/port-already-allocated.md
└── frontend/vite-hmr-not-reloading.md
```

Each file names the **Error** (what was observed), its **Occurrences**
(dates, environment), the **Cause** and the **Solution**, written for someone
who wasn't there. Same cause as an existing entry? Add an occurrence to it
instead of a new file; link related entries by relative path. Example:

```markdown
# Vite does not reload on save in the dev container

**Error:** editing `frontend/src` changes nothing in the browser under `just up`.

**Occurrences:** 2026-01-01 (WSL2, repo under /mnt/c).

**Cause:** file change events do not cross the Windows/Linux filesystem
boundary, so Vite never sees the edit.

**Solution:** move the repo into the Linux filesystem (`~/`), or set
`server.watch.usePolling` in `vite.config.ts`.
```
