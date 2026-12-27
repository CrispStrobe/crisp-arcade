// SPDX-License-Identifier: MPL-2.0
// Exercise the real compiler without the separately populated extension cache.
import assert from 'node:assert/strict';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {translateForPackage} from '../src/compiled/package.mjs';
import {VENDORED_EXTENSIONS} from '../src/pxt/glue.js';

const cache = await mkdtemp(join(tmpdir(), 'empty-cache-'));
process.env.BW_ARCADE_EXTENSION_CACHE = cache;
try {
    assert.equal(VENDORED_EXTENSIONS.length, 19);
    for (const {id, spec, repo, commit, licenceText} of VENDORED_EXTENSIONS) {
        const {extensions, licences} = await translateForPackage({
            'pxt.json': JSON.stringify({name: 'Check', files: ['main.ts'],
                dependencies: {device: '*', [id]: spec}, testDependencies: {[id]: '*'}}),
            'main.ts': 'scene.setBackgroundColor(8)'
        });
        assert.ok(extensions.some(e => e.repo === repo && e.commit === commit), spec);
        assert.ok(licences.includes(commit) && licences.includes(licenceText.text.trim()), spec);
        if (id === 'arcade-carnival') {
            assert.deepEqual(extensions.map(e => e.repo), ['jwunderl/arcade-sprite-util', 'jwunderl/pxt-status-bar',
                'microsoft/arcade-carnival', 'microsoft/arcade-text']);
        }
        console.log(spec, extensions.length);
    }
} finally {
    await rm(cache, {recursive: true, force: true});
}
