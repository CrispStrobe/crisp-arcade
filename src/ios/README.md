## iOS app

On macOS with Xcode and Emscripten 3.1.64, build an offline UIKit app
with the compiled Wasm game embedded in WebKit.

```sh
node cli.mjs ios examples/beacon-shift/pxt.json Beacon.app simulator org.crisp.arcade.beacon
xcrun simctl install booted Beacon.app
xcrun simctl launch booted org.crisp.arcade.beacon
```

The `device` profile builds an unsigned ARM64 app for iPhone or iPad.
Physical installation needs Apple signing and provisioning. The app
uses AOT WebAssembly for the game and UIKit for the native shell.
