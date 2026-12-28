# Source and notices

Copyright © 2026 Christian Ströbele (CrispStrobe).
Our compiler, runtime, CLI, export adapters, tests and original example games in
this repository are available under the [Mozilla Public License 2.0](LICENSE).
Source for the distributed runtime and player is available from
[crisp-arcade](https://github.com/CrispStrobe/crisp-arcade).

This project starts from the compiled Arcade backend, PXT bridge, web host,
and tests in [CrispWright at 9d81c207](https://github.com/CrispStrobe/crispwright/tree/9d81c207e7d0e7df08c091293024187392296e36).
The earlier [BSD notice](vendor/CrispWright-BSD.txt) is retained. The
original publication retains its terms.

## Separately licensed components

- The MIT-licensed MakeCode Arcade 4.2.1 and PXT core 13.2.1 inputs are
  downloaded by explicit setup. Their original notices accompany the
  downloaded files and exports. The compiler lock includes SHA-256 digests
  for both packages and each extracted file.
- [Bundled Arcade extensions](vendor/extensions/arcade.json) are the Arcade
  subset of CrispWright's pinned extension data from that same revision.
  Each entry retains its own MIT notice, commit, file contents and origin.
  The separate extension lock contains metadata, not redistribution grants.
- [CrispBASIC support files](vendor/basic) retain their BSD-3-Clause license.
  The WebAssembly toolchain notices there cover the pinned Emscripten inputs.
- TypeScript is an Apache-2.0 build dependency. Linux builds link to the
  system's SDL2 and math libraries. These tools have their own terms.

Review any additional dependencies and game assets before redistribution.
The runtime's license does not decide the terms of independent game files.
