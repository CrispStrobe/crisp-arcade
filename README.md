# Crisp Arcade

Compile MakeCode Arcade projects into standalone games.
[Play Star Ferry](https://crispstrobe.github.io/crisp-arcade/) or build the
[example](examples/star-ferry) yourself. Steer with the arrow keys, collect
twelve stars, and hold Z to boost. Touch controls are included.

## Build a game

Use Node.js 22.12 or newer, npm and tar. Run the following in a fresh clone.

```sh
npm ci --ignore-scripts
node cli.mjs setup
node cli.mjs linux examples/star-ferry/pxt.json out-linux
./out-linux/arcade-probe
node cli.mjs web examples/star-ferry/pxt.json game.html
```

Linux needs a C11 compiler, pkg-config and SDL2 development headers.
The web target needs Emscripten 3.1.64 on PATH or set `EMCC`.
Open the resulting single HTML document in your browser. A stable HTTP
origin is best for persistent saves. Stop ends the worker, and each
restart creates a fresh instance. No editor or build server is needed to play.

Replace the example manifest with a `.ts` file, MakeCode Python `.py` file
or the `pxt.json` of a trusted project. Always use a new output path.
The compiler uses a fresh PXT context for each game and checks its SDK
bytes before executing them. Keep builds of untrusted projects isolated.

Setup installs only the pinned compiler inputs and notices in your user
cache. Set `CRISP_ARCADE_SDK` to reuse an existing verified Arcade SDK.
Compilation is offline. Nineteen extension releases are included. Additional
locked dependencies require their checked files in `BW_ARCADE_EXTENSION_CACHE`
using CrispWright's cache layout.

## Check the build

```sh
npm test
npx playwright install chromium firefox webkit
node cli.mjs web test/check.ts check.html
npm run test:web -- check.html
node test/play.mjs game.html
```

The browser tests use the exported document and need a working audio sink.
They check graphics, button edges, touch reset, nonzero Web Audio samples,
offline operation and storage through five launches. Physical devices,
speakers and performance require separate checks.

## License

Our code is [MPL 2.0](LICENSE). See [source and third-party notices](NOTICE.md).
