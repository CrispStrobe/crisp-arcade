// SPDX-License-Identifier: MPL-2.0
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium, firefox, webkit} from 'playwright';

const [url, hexDirectory] = process.argv.slice(2);
assert.ok(url && hexDirectory, 'Pass the HTTP demo URL and the directory of verified .hex bases.');
const boards = JSON.parse(await readFile(new URL('../../src/firmware/boards.json', import.meta.url), 'utf8'));
const origin = new URL(url).origin;
const match = new Map();
for (const engine of [chromium, firefox, webkit]) {
    const browser = await engine.launch();
    try {
        const page = await browser.newPage();
        const external = [];
        await page.route(url => /^https?:/.test(url.protocol) && url.origin !== origin, route => {
            const request = route.request();
            external.push(request.url());
            return route.abort();
        });
        await page.goto(url);
        for (const [variant, board] of Object.entries(boards)) {
            await page.selectOption('#board', variant);
            await page.locator('#base').setInputFiles(join(hexDirectory, board.base + '.hex'));
            await page.getByRole('button', {name: 'Compile firmware'}).click();
            const link = page.getByRole('link', {name: 'Download firmware'});
            await link.waitFor({timeout: 20000}).catch(async error => {
                throw new Error(await page.locator('#status').textContent(), {cause: error});
            });
            assert.equal(await link.getAttribute('download'), 'beacon-shift-' + variant + '.' + board.format);
            const receipt = await link.evaluate(async (link, format) => {
                const response = await fetch(link.href);
                if (!response.ok) throw new Error('Could not read the generated firmware');
                const bytes = await response.arrayBuffer();
                const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
                const sha = Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
                return {length: bytes.byteLength, family: format === 'uf2' ? new DataView(bytes).getUint32(28, true) : null, sha};
            }, board.format);
            assert.ok(receipt.length > 512);
            assert.equal(receipt.family, board.family ? Number(board.family) : null);
            if (match.has(variant)) assert.deepEqual(receipt, match.get(variant));
            else match.set(variant, receipt);
            // The Linux Chromium headless shell cancels even trivial blob downloads.
            // Verify its blob above and exercise file saving in Firefox and WebKit.
            if (engine !== chromium) {
                const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
                const saved = await readFile(await download.path());
                assert.equal(createHash('sha256').update(saved).digest('hex'), receipt.sha);
            }
            console.log(engine.name(), variant, receipt.length, receipt.sha);
        }
        await page.locator('#base').setInputFiles({name: 'bad.hex', mimeType: 'text/plain', buffer: Buffer.from('not a base')});
        await page.getByRole('button', {name: 'Compile firmware'}).click();
        await page.getByText('Firmware base does not match the selected board', {exact: false}).waitFor();
        assert.equal(await page.locator('#download').isVisible(), false);
        assert.deepEqual(external, []);
    } finally {
        await browser.close();
    }
}
