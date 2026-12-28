#!/usr/bin/env node
// SPDX-License-Identifier: MPL-2.0
const [command, input, output, ...extras] = process.argv.slice(2);
if (command === 'setup' && !input) {
    const {setup} = await import('./src/setup.mjs');
    console.log(await setup());
} else if (command === 'firmware' && input && output && extras.length === 2) {
    const {buildFirmware} = await import('./src/firmware/build.mjs');
    console.log(JSON.stringify(await buildFirmware(input, output, ...extras)));
} else if (command === 'web' && input && output && !extras.length) {
    const {buildWeb} = await import('./src/web/build.mjs');
    console.log(JSON.stringify(await buildWeb(input, output)));
} else if (command === 'linux' && input && output && !extras.length) {
    const {buildLinux} = await import('./src/index.mjs');
    console.log(JSON.stringify(await buildLinux(input, output)));
} else if (command === 'desktop' && input && output && !extras.length) {
    const {buildDesktop} = await import('./src/desktop/build.mjs');
    console.log(JSON.stringify(await buildDesktop(input, output)));
} else if (command === 'ios' && input && output && extras.length <= 2) {
    const {buildIOS} = await import('./src/ios/build.mjs');
    console.log(JSON.stringify(await buildIOS(input, output, ...extras)));
} else if (command === 'android' && input && output && extras.length <= 1) {
    const {buildAndroid} = await import('./src/android/build.mjs');
    console.log(JSON.stringify(await buildAndroid(input, output, extras[0])));
} else {
    console.error('Usage: crisp-arcade setup | firmware <input> game.uf2 board base.hex | web <input> game.html | linux <input> new-directory | desktop <input> new-package | ios <input> game.app [simulator|device] [id] | android <input> game.apk [id]');
    process.exitCode = 2;
}
