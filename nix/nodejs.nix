# Node.js 24 (LTS), the newest build on cache.nixos.org (nixpkgs-unstable):
# a prebuilt binary, nothing compiles. Must match the `node:24` base image in
# frontend/*Dockerfile. The assertion fails the build if a lock bump changes
# the version, so it never moves silently. Bump: `nix flake update
# nixpkgs-unstable`, then the version below.
{ pkgs, unstable }:
let
  version = "24.21.0";
  node = if unstable != null then unstable.nodejs_24 else pkgs.nodejs_24;
in
assert unstable == null || node.version == version;
node
