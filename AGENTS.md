# Agent instructions

A frontend-only React + TypeScript mind map tool (Google Drive storage).
Read [README.md](README.md), [CONTRIBUTING.md](CONTRIBUTING.md)
and [docs/Specifications.md](docs/Specifications.md) before changing
anything; they are the source of truth. The hard rules:

- **Solo project, no pull requests.** Small changes go straight to `main`;
  larger ones on a short-lived branch, rebased and fast-forwarded into `main`.
- **Conventional Commits**: `<type>[(scope)][!]: description`, lower-case
  subject, no trailing period.
- **Signed, signed-off commits**: `git commit -s` with signing configured;
  the `commit-msg` hook rejects anything else. Never `--no-verify`.
- **`just check` passes** before a commit lands on `main`.
- **TypeScript only**: no JavaScript files, no `any`, no `@ts-ignore`.
- **Tests** come with every change: unit tests for JSON logic, Testing
  Library tests for components; a bug fix starts with a failing test.
- **Accessibility** is tested: new panels and dialogs get an
  `expectNoA11yViolations()` check (`src/test/axe.ts`) and, for real-browser
  checks, a case in `frontend/e2e/accessibility.spec.ts`.
- **No backend.** The browser talks to Google Drive directly; nothing is
  proxied.
- **Tooling** comes from the Nix dev shell (`nix develop`). A new tool goes
  in its own `nix/<tool>.nix`, listed in `nix/tools.nix`, pinned to its latest
  **prebuilt** release (official binary, else the newest build on
  `cache.nixos.org` with its version asserted). Never compile on
  `nix develop`.
- **Docker** is the host's root daemon (`docker compose`), not Podman.
- **No OS-specific scripts**: helper scripts are Python 3 (standard library
  only); `justfile` recipes stay short and call them.
- **Comments** stay short and explain why, not what. Actionable notes use
  [PEP 350](https://peps.python.org/pep-0350/) codetags:
  `// TODO: why it is needed <ABC 2026-12-11 p:2 t:#42>`.
- Record incidents and their fixes under `docs/troubleshooting/<area>/`.
- AI-assisted commits carry a `Co-Authored-By:` trailer naming the assistant.
