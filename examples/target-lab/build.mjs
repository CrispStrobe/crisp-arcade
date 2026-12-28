// SPDX-License-Identifier: MPL-2.0
import {mkdir, readFile, writeFile, copyFile} from 'node:fs/promises';
import {resolve, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readInput, readSDK, buildWeb} from '../../src/index.mjs';
import {PXT_GLUE_JS} from '../../src/pxt/glue.js';

const [destination] = process.argv.slice(2);
const input = fileURLToPath(new URL('../beacon-shift/pxt.json', import.meta.url));
if (!destination) throw new Error('Usage: node examples/target-lab/build.mjs new-directory');
const out = resolve(destination);
const sdk = readSDK();
const project = await readInput(input);
const files = [
    ['target.json', sdk['target.json']],
    ['pxtworker.js', sdk['pxtworker.js']],
    ['compiler.js', PXT_GLUE_JS],
    ['project.json', JSON.stringify(project)],
    ['boards.json', await readFile(new URL('../../src/firmware/boards.json', import.meta.url))],
    ['validate.js', await readFile(new URL('../../src/firmware/validate.mjs', import.meta.url))],
    ['LICENSE-PXT.txt', sdk['LICENSE-pxt-core.txt']],
    ['LICENSE-ARCADE.txt', sdk['LICENSE-pxt-arcade.txt']]
];
await mkdir(out);
for (const [name, bytes] of files) await writeFile(join(out, name), bytes);
for (const name of ['index.html', 'page.js', 'worker.js']) {
    await copyFile(new URL(name, import.meta.url), join(out, name));
}
const {program, wasm} = await buildWeb(input, join(out, 'play.html'));
await writeFile(join(out, 'build.json'), JSON.stringify({program, wasm}));
console.log(JSON.stringify({program, wasm}));
