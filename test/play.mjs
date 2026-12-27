// SPDX-License-Identifier: MPL-2.0
// Check actual movement in the built game. No instrumentation in the player.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {chromium, firefox, webkit} from 'playwright';

const file = process.argv[2];
const url = file.startsWith('https://') ? file : pathToFileURL(file).href;
for (const engine of [chromium, firefox, webkit]) {
    const browser = await engine.launch();
    try {
        const page = await browser.newPage({hasTouch: true, viewport: {width: 390, height: 844}});
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await page.goto(url);
        assert.equal(await page.textContent('h1'), 'Star Ferry');
        await page.tap('#start');
        // Locate the cyan windows on the ferry.
        const position = threshold => page.waitForFunction(minimum => {
            const ctx = document.querySelector('canvas').getContext('2d');
            const {data} = ctx.getImageData(0, 0, 160, 120);
            let sum = 0, count = 0;
            for (let k = 0; k < data.length; k += 4) {
                if (data[k] === 135 && data[k + 1] === 242 && data[k + 2] === 255) {
                    sum += (k / 4) % 160;
                    count++;
                }
            }
            return count && sum / count > minimum && sum / count;
        }, threshold, {timeout: 20000}).then(handle => handle.jsonValue());
        const initial = await position(0);
        await page.keyboard.down('ArrowRight');
        const moved = await position(initial + 5);
        await page.keyboard.up('ArrowRight');
        await page.click('#stop');
        assert.equal(await page.textContent('#status'), 'Stopped');
        assert.deepEqual(errors, []);
        console.log(JSON.stringify({engine: engine.name(), version: browser.version(), initial, moved}));
    } finally {
        await browser.close();
    }
}
