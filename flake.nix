{
  description = "Mind map tool: Nix dev shell + Just + Docker";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-25.05";
  # Newest prebuilt packages, for tools with no official binary release
  # (see nix/nodejs.nix).
  inputs.nixpkgs-unstable.url = "github:NixOS/nixpkgs/nixpkgs-unstable";

  outputs = { self, nixpkgs, nixpkgs-unstable }:
    let
      systems = [ "x86_64-linux" "aarch64-linux" "x86_64-darwin" "aarch64-darwin" ];
      forAllSystems = f:
        nixpkgs.lib.genAttrs systems (system:
          f nixpkgs.legacyPackages.${system}
            # unstable no longer supports Intel Macs; nix/ falls back to stable there
            (if system == "x86_64-darwin" then null else nixpkgs-unstable.legacyPackages.${system}));
    in
    {
      devShells = forAllSystems (pkgs: unstable: {
        default = pkgs.mkShellNoCC {
          packages = import ./nix/tools.nix { inherit pkgs unstable; };

          # Playwright uses these browsers instead of downloading its own.
          PLAYWRIGHT_BROWSERS_PATH = import ./nix/playwright.nix { inherit pkgs unstable; };
          PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS = "true";
          PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD = "1";

          shellHook = ''
            # --- .env ----------------------------------------------------
            if [ ! -e .env ] && [ -f .env.example ]; then
              cp .env.example .env && echo "env: created .env from .env.example"
            fi
            # Carry over variables added to .env.example since .env was made.
            if [ -f .env ] && [ -f .env.example ]; then
              for key in $(sed -nE 's/^([A-Za-z_][A-Za-z0-9_]*)=.*/\1/p' .env.example); do
                if ! grep -qE "^$key=" .env; then
                  grep -E "^$key=" .env.example >> .env
                  echo "env: added $key from .env.example"
                fi
              done
            fi
            if [ -f .env ]; then
              set -a
              . ./.env
              set +a
            fi

            # --- Docker (host, root daemon) -----------------------------
            # Not provided by Nix: a root daemon has to be installed and
            # running on the host. Only warn, so tests and linting still work.
            if ! command -v docker >/dev/null 2>&1; then
              echo "docker: not found -- install Docker Engine (or Docker Desktop) on the host" >&2
            elif ! docker info >/dev/null 2>&1; then
              echo "docker: daemon unreachable -- start it, and add yourself to the 'docker' group" >&2
            fi

            # --- git hooks ----------------------------------------------
            # git's default .git/hooks/ is not version-controlled.
            if git rev-parse --is-inside-work-tree >/dev/null 2>&1 \
               && [ "$(git config --local core.hooksPath 2>/dev/null || true)" != ".githooks" ]; then
              git config --local core.hooksPath .githooks
              echo "git: hooks enabled (.githooks -- Conventional Commits, signed commits)"
            fi

            # --- frontend dependencies ----------------------------------
            if [ -f frontend/package-lock.json ] && [ ! -d frontend/node_modules ]; then
              echo "npm: frontend/node_modules missing -- run 'just install'"
            fi

            echo "dev shell ready -- run 'just' to see available commands. node $(node --version)" | lolcat
          '';
        };
      });
    };
}
