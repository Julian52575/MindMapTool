# Dev-shell CLIs, one file per tool, each pinned to its latest prebuilt
# release: nothing here compiles on `nix develop`. Each file says how to bump it.
# Docker is not here: the project uses the host's root Docker daemon.
{ pkgs, unstable }:
map (file: pkgs.lib.getBin (import file { inherit pkgs unstable; })) [
  ./actionlint.nix
  ./jq.nix
  ./just.nix
  ./lolcat.nix
  ./nodejs.nix
  ./shellcheck.nix
  ./zizmor.nix
]
