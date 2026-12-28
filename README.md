# Crisp Arcade

Compile MakeCode Arcade projects into standalone games.
[Play Star Ferry](https://crispstrobe.github.io/crisp-arcade/) or build the
[example](examples/star-ferry) yourself. Steer with the arrow keys, collect
twelve stars, and hold Z to boost. Touch controls are included.

[Play Beacon Shift](https://crispstrobe.github.io/crisp-arcade/beacon-shift.html)
or build it from [the example project](examples/beacon-shift). Move with the
direction pad or arrow keys. Press **A** (Z) near an amber beacon and **B** (X)
near a blue beacon. Light all six. The first pair is within reach at launch.

[Try the build-target demo](https://crispstrobe.github.io/crisp-arcade/targets/)
for WebAssembly and seven console profiles. [Build it locally](examples/target-lab).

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

## Native desktop packages

Use Apple Silicon macOS with Apple Clang and pkgconf, or x64 Windows with
MSYS2 UCRT64 GCC and pkgconf. Use SDL2 2.32.10 as in the
[desktop workflow](.github/workflows/desktop.yml). Set `PKG_CONFIG_PATH`
to its pkg-config directory and `CRISP_SDL2_LICENSE` to its license.
Run setup first.

```sh
node cli.mjs desktop examples/beacon-shift/pxt.json Beacon.app  # macOS
node cli.mjs desktop examples/beacon-shift/pxt.json Beacon      # Windows
```

Open the Mac app or run `Beacon/Arcade.exe`. The output bundles SDL2 and
its notice. The macOS development bundle uses an ad hoc signature.
Store signing, notarization, Intel Macs and Windows ARM64 are separate targets.

See the [iOS app exporter](src/ios) for iPhone and iPad build instructions.

## Native Android APK

Use x86-64 Linux, a JDK (17 or 21), zip and the Android SDK command-line
tools. Set `ANDROID_HOME` to the SDK root. If `ANDROID_NDK_HOME` is set,
it must point at the NDK version below.

```sh
sdkmanager 'platforms;android-36' 'build-tools;35.0.0' 'ndk;26.3.11579264' platform-tools
node cli.mjs android examples/star-ferry/pxt.json ferry.apk org.crisp.arcade.starferry
adb install ferry.apk
```

The optional last argument is the application ID. Give each game a unique
ID to separate saves. Without an ID the exporter derives one from the title.
Each build uses a fresh temporary development key and deletes it afterwards.
Updating a previous install with a different key requires uninstalling the
old build, which erases local saves. This exporter is for testing.

The APK targets API 36 and supports Android 10 or later on ARM64 and
x86-64. The Activity draws a 160×120 framebuffer, accepts multitouch,
D-pad, arrow keys and Z/X, and plays mono audio through AudioTrack.
An isolated service runs the compiled game. The Activity keeps settings
in app-private preferences. Home pauses play. Restart replaces the game
process and retains saved settings. Games with other display sizes are
unsupported. Read license notices in `assets/NOTICES.txt` inside the APK.

Run `bash test/bridge.sh` with Clang and a Linux JDK to check the native
bridge, PCM and save format. The [Android workflow](.github/workflows/android.yml)
also exercises two APKs on a disposable Android 15 emulator.

## Console firmware

Use a PXT Arcade 4.2.1 board base from your integrated CrispWright
checkout's `packages/scratch-gui/static/makecode/arcade/hexcache/`.
The [board manifest](src/firmware/boards.json) lists the exact base
filename stem and SHA-256 for each supported profile.

```sh
node cli.mjs firmware examples/beacon-shift/pxt.json beacon.uf2 rp2040 /path/to/rp2040-base.hex
```

The supported UF2 profiles are `rp2040`, `stm32f401`, `samd51`,
`samd51adafruit`, and `n4`. Profiles `n3` and `gdk` emit Intel HEX.
Builds are offline and require a verified firmware base for the exact
hardware and native dependency set PXT requests. The integrated hardware
picker identifies the profile for a product. Review the board and base
terms before redistributing firmware. The exporter never flashes hardware.

## Build API

Use the [build form](https://crisp-arcade-builds.vercel.app/) to choose a
sample and queue a build.

Deploy this repository as a Vercel Node.js project. `GET /api/builds`
returns the supported samples and targets. Set `ARCADE_API_KEY` to an
operator-generated secret. Use a fine-grained GitHub credential with
Actions write access to this repository. Supply it per request in
`X-Arcade-Actions-Token` or configure it in the server's
`ARCADE_ACTIONS_TOKEN` environment variable. The API queues builds on
GitHub Actions.

```sh
curl -X POST "$ARCADE_BUILD_URL/api/builds" \
  -H "Authorization: Bearer $ARCADE_API_KEY" \
  -H "X-Arcade-Actions-Token: $ARCADE_ACTIONS_TOKEN" \
  -H 'Content-Type: application/json' \
  --data '{"sample":"beacon-shift","target":"linux"}'
```

A successful submission returns 202 and its status URL. Fetch that URL
with the same key. Completed builds link to the public Actions run's
artifacts, where a GitHub account can download the bundle. Each artifact
contains an archive that preserves executable permissions. A new request
for the same sample and target can supersede an earlier queued request.
The API builds the repository's original samples. Use the browser demo for
console compilation against a local base.

## Check the build

```sh
npm test
node test/bundled.mjs
npx playwright install chromium firefox webkit
node cli.mjs web test/check.ts check.html
npm run test:web -- check.html
node test/play.mjs game.html
```

The bundled extension check compiles one project for each release with an
empty extension cache. It verifies the recorded commits and license text,
including transitive dependencies.

The browser tests use the exported document and need a working audio sink.
They check graphics, button edges, touch reset, nonzero Web Audio samples,
offline operation and storage through five launches. Physical devices,
speakers and performance require separate checks.

## License

Our code is [MPL 2.0](LICENSE). See [source and third-party notices](NOTICE.md).
