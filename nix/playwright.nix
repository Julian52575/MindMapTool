# Browsers for the Playwright end-to-end tests, the newest build on
# cache.nixos.org (nixpkgs-unstable): nothing compiles. `@playwright/test` in
# frontend/package.json must be this exact version, or Playwright looks for
# other browser builds. The assertion stops a lock bump from moving it
# silently. Bump: `nix flake update nixpkgs-unstable`, then the version below
# and `npm install -E @playwright/test@<version>`.
{ pkgs, unstable }:
let
  version = "1.64.1";
  driver = if unstable != null then unstable.playwright-driver else pkgs.playwright-driver;
in
assert unstable == null || driver.version == version;
driver.browsers
