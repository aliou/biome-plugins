{
  description = "biome-plugins";

  inputs.nixpkgs.url = "github:nixos/nixpkgs/nixos-26.05";

  outputs =
    { nixpkgs, ... }:
    let
      systems = [
        "aarch64-darwin"
        "x86_64-linux"
        "aarch64-linux"
      ];
      forAllSystems = nixpkgs.lib.genAttrs systems;

      perSystem = forAllSystems (
        system:
        let
          pkgs = nixpkgs.legacyPackages.${system};
        in
        pkgs.mkShell {
          packages = with pkgs; [
            lefthook
            nodejs
            pnpm_11
          ];

          shellHook = ''
            lefthook install --reset-hooks-path
          '';
        }
      );
    in
    {
      devShells = forAllSystems (system: {
        default = perSystem.${system};
      });
    };
}
