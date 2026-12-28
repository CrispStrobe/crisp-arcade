# Beacon Shift build targets

The same project produces a playable WebAssembly document and seven
different board firmware images. Emscripten builds WebAssembly when
you assemble the demo. PXT builds UF2 or Intel HEX in a browser worker when you
press Compile firmware.

```sh
npm ci --ignore-scripts
node cli.mjs setup
# Activate Emscripten 3.1.64 as for the web exporter.
node examples/target-lab/build.mjs out-target-lab
python3 -m http.server 8752 --bind 127.0.0.1 --directory out-target-lab
```

Open the root of that server. Play the WebAssembly build or select
a board profile and choose its exact PXT 4.2.1 firmware base.
The demo checks the requested PXT build identity, the base SHA-256
and the UF2 family ID or Intel HEX records. Use the original local bases under
`packages/scratch-gui/static/makecode/arcade/hexcache/` in an integrated
CrispWright checkout. The picker shows the expected filename for
each board. The base is read locally and never included in the site.
The selected build target must match the hardware's MakeCode profile.

Run the browser checks with the original bases and Playwright installed.

```sh
node examples/target-lab/verify.mjs http://127.0.0.1:8752/ /path/to/arcade/hexcache
node test/play-beacon.mjs out-target-lab/play.html
```

The checks validate firmware output and refusal of a bad base. Actual
installation and play on the console require a hardware test.

GitHub Pages serves the build and worker assets. For a network build API,
a Vercel Function can accept an authenticated job and return its ID.
Use isolated builders with pinned SDKs to produce native artifacts,
and return a download URL once a worker has verified its output.
