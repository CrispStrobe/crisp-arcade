// SPDX-License-Identifier: MPL-2.0
import assert from 'node:assert/strict';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {buildFirmware} from 'crisp-arcade/firmware';

test('firmware refuses mismatched output and an unverified base before compiling', async t => {
    const dir = await mkdtemp(join(tmpdir(), 'arcade-firmware-'));
    t.after(() => rm(dir, {recursive: true, force: true}));
    const base = join(dir, 'fake.hex');
    await writeFile(base, ':00000001FF\n');
    await assert.rejects(buildFirmware('missing.ts', 'out.uf2', 'unknown', base), /Choose a board/);
    await assert.rejects(buildFirmware('missing.ts', 'out.hex', 'rp2040', base), /new \.uf2/);
    await assert.rejects(buildFirmware('missing.ts', 'out.uf2', 'rp2040', base), /Firmware base does not match/);
});
