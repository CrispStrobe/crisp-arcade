// SPDX-License-Identifier: MPL-2.0
import assert from 'node:assert/strict';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {readSDK, setup} from '../src/setup.mjs';
import {VENDORED_EXTENSIONS} from '../src/pxt/glue.js';
import {lockedExtension, lockedExtensionOptions} from '../src/extensions.mjs';

test('An absent or modified SDK cannot be loaded as the pinned compiler', async t => {
    const dir = await mkdtemp(join(tmpdir(), 'arcade-sdk-'));
    t.after(() => rm(dir, {recursive: true, force: true}));
    assert.throws(() => readSDK(dir), /Missing SDK file/);
    await writeFile(join(dir, 'target.json'), '{}');
    assert.throws(() => readSDK(dir), /checksum mismatch/);
    await assert.rejects(setup(dir), /checksum mismatch/);
});

test('Unlisted dependencies never fall through to a network fetch', async () => {
    const {fetch} = lockedExtensionOptions;
    assert.equal((await fetch('https://raw.githubusercontent.com/a/b/HEAD/pxt.json')).status, 404);
    assert.equal((await fetch('https://example.invalid/anything')).status, 404);
});

test('Bundled extensions retain their exact provenance by tag, commit and supported default ref', () => {
    for (const entry of VENDORED_EXTENSIONS) {
        const base = 'github:' + entry.repo;
        for (const spec of [entry.spec, base + '#' + entry.commit, ...(entry.untagged ? [base] : [])]) {
            const match = lockedExtension(spec);
            assert.equal(match.commit, entry.commit, spec);
            assert.equal(match.licenceText.text, entry.licenceText.text, spec);
        }
    }
    assert.equal(lockedExtension('github:jwunderl/pxt-status-bar#invalid'), null);
});
