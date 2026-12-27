#!/usr/bin/env node
// SPDX-License-Identifier: MPL-2.0
const [command, input, output, ...extras] = process.argv.slice(2);
if (command === 'setup' && !input) {
    const {setup} = await import('./src/setup.mjs');
    console.log(await setup());
} else if (command === 'web' && input && output && !extras.length) {
    const {buildWeb} = await import('./src/web/build.mjs');
    console.log(JSON.stringify(await buildWeb(input, output)));
} else if (command === 'linux' && input && output && !extras.length) {
    const {buildLinux} = await import('./src/index.mjs');
    console.log(JSON.stringify(await buildLinux(input, output)));
} else {
    console.error('Usage: crisp-arcade setup | web <input> game.html | linux <input> new-directory');
    process.exitCode = 2;
}
