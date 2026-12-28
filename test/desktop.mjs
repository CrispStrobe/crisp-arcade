// SPDX-License-Identifier: MPL-2.0
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {mkdir, mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {setTimeout} from 'node:timers/promises';
import {promisify} from 'node:util';

const run = promisify(execFile);
const [program] = process.argv.slice(2);
assert.ok(program, 'Pass the compiled settings fixture executable');
const temporary = await mkdtemp(join(tmpdir(), 'arcade test é-'));
const env = {...process.env, SDL_VIDEODRIVER: 'dummy', SDL_AUDIODRIVER: 'dummy',
    BW_ARCADE_PROBE_PERSIST_SCORES: '1', XDG_DATA_HOME: temporary};
if (process.platform === 'win32') {
    // Ensure every non-system DLL comes from the built package.
    for (const key of Object.keys(env)) if (key.toLowerCase() === 'path') delete env[key];
    env.Path = join(env.SystemRoot ?? 'C:/Windows', 'System32');
}
const probe = (folder, ...args) => run(resolve(program), ['--probe', folder, ...args], {env, timeout: 10000});
const expect = async (directory, index, color) => {
    const path = join(directory, 'frame-' + index + '.rgb');
    let bytes;
    for (let i = 0; i < 80; i++) {
        try {
            bytes = await readFile(path);
            if (bytes.length === 160 * 120 * 3) break;
        } catch (error) {
            if (error.code !== 'ENOENT') throw error;
        }
        await setTimeout(50);
    }
    assert.equal(bytes?.length, 160 * 120 * 3);
    const pixel = Buffer.from(color, 'hex');
    const expected = Buffer.alloc(bytes.length, pixel);
    assert.deepEqual(bytes, expected);
};

try {
    const initial = join(temporary, 'original');
    const restarted = join(temporary, 'after reset');
    const reopened = join(temporary, 'after reopen');
    for (const folder of [initial, restarted, reopened]) await mkdir(folder);
    await probe(initial, 'wait=180', '+left', 'wait=100', '-left', 'wait=100', 'b', 'restart:' + restarted, 'wait=180');
    await expect(initial, 1, 'ffffff');
    await expect(initial, 3, '003fad');
    await expect(restarted, 1, 'ff2121');
    await probe(reopened, 'wait=180');
    await expect(reopened, 1, 'ff93c4');
    console.log(process.platform, process.arch, 'button input, clean reset, and settings restored twice');
} finally {
    await rm(temporary, {recursive: true, force: true});
}
