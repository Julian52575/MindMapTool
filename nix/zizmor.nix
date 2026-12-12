# zizmor, official release binary. The Linux builds link glibc dynamically,
# so autoPatchelfHook points them at Nix's loader (a patch, not a compile).
# Bump: version, then the four hashes (`nix store prefetch-file <url>`).
{ pkgs, ... }:
let
  system = pkgs.stdenv.hostPlatform.system;
  target = {
    x86_64-linux = "x86_64-unknown-linux-gnu";
    aarch64-linux = "aarch64-unknown-linux-gnu";
    x86_64-darwin = "x86_64-apple-darwin";
    aarch64-darwin = "aarch64-apple-darwin";
  }.${system};
  hash = {
    x86_64-linux = "sha256-PmowHHqCCiUBkV9anejASG2oK97Hll8GhHdTiph0PUM=";
    aarch64-linux = "sha256-qkh8eSp8u+huT43M07Zt4zs7UYE8CQqqCELX6gij/DU=";
    x86_64-darwin = "sha256-i2CdOCQ8bdbd0pv5PQLYhutQc4P+RzWxzec+ZuTeTyk=";
    aarch64-darwin = "sha256-aFFtRXI6rDbpyHxH1W6EGACfy5GcbOtEUU2FudDBwBE=";
  }.${system};
in
pkgs.stdenv.mkDerivation rec {
  pname = "zizmor";
  version = "1.33.1";
  src = pkgs.fetchurl {
    url = "https://github.com/zizmorcore/zizmor/releases/download/v${version}/zizmor-${target}.tar.gz";
    inherit hash;
  };
  sourceRoot = ".";
  nativeBuildInputs = pkgs.lib.optionals pkgs.stdenv.hostPlatform.isLinux [ pkgs.autoPatchelfHook ];
  buildInputs = pkgs.lib.optionals pkgs.stdenv.hostPlatform.isLinux [ pkgs.stdenv.cc.cc.lib ];
  dontConfigure = true;
  dontBuild = true;
  installPhase = "install -Dm755 zizmor $out/bin/zizmor";
}
