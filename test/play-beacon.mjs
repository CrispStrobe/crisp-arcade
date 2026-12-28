// SPDX-License-Identifier: MPL-2.0
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {chromium, firefox, webkit} from 'playwright';

const input = process.argv[2];
assert.ok(input, 'Pass the exported Beacon Shift HTML file or HTTPS URL.');
const url = input.startsWith('https://') ? input : pathToFileURL(input).href;

for (const engine of [chromium, firefox, webkit]) {
    const browser = await engine.launch();
    try {
        for (const touch of [true, false]) {
            const page = await browser.newPage(touch ?
                {hasTouch: true, viewport: {width: 390, height: 844}} :
                {viewport: {width: 1280, height: 720}});
            try {
                const errors = [];
                page.on('pageerror', error => errors.push(error.message));
                await page.goto(url);
                assert.equal(await page.locator('h1').textContent(), 'Beacon Shift');
                await page.getByRole('button', {name: 'Start', exact: true}).click();
                const a = page.getByRole('button', {name: 'A', exact: true});
                const b = page.getByRole('button', {name: 'B', exact: true});
                assert.ok(await a.isVisible() && await b.isVisible());

                const waitForBeacons = async (amber, blue) => {
                    const state = await page.waitForFunction(([wantAmber, wantBlue]) => {
                        const canvas = document.querySelector('canvas').getContext('2d');
                        const pixel = x => [...canvas.getImageData(x, 56, 1, 1).data].slice(0, 3).join(',');
                        const white = '255,255,255';
                        // The odd-sized sprite's center pixel is one pixel above and left of its integer position.
                        const colors = [pixel(65), pixel(93)];
                        return colors.every((color, i) => color === ([wantAmber, wantBlue][i] ? white :
                            ['255,129,53', '135,242,255'][i])) && colors;
                    }, [amber, blue]);
                    await state.dispose();
                };
                await waitForBeacons(false, false);
                if (touch) await a.tap();
                else await page.keyboard.press('x');
                await waitForBeacons(touch, !touch);
                if (touch) await b.tap();
                else await page.keyboard.press('z');
                await waitForBeacons(true, true);
                assert.deepEqual(errors, []);
                console.log(engine.name(), touch ? 'touch A then B' : 'keyboard X then Z', 'passed');
            } finally {
                await page.close();
            }
        }
    } finally {
        await browser.close();
    }
}
