// SPDX-License-Identifier: MPL-2.0
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createBuildHandler} from '../api/builds.js';

const build = createBuildHandler({settings: {}});
const {samples, targets} = await (await build(new Request('https://catalog.test/api/builds'))).json();
const worker = await readFile(new URL('./workflows/build-sample.yml', import.meta.url), 'utf8');
for (const [input, expected] of [['sample', samples], ['target', targets]]) {
    // The dispatch workflow declares each choice list on a single line.
    const options = new RegExp(`^      ${input}:\\n(?:        [^\\n]+\\n)*?        options: \\[([^\\n]+)\\]$`, 'm');
    const actual = worker.match(options)?.[1].split(',').map(choice => choice.trim());
    assert.deepEqual(actual, expected, 'Worker and API must offer the same ' + input + ' choices');
}
