// SPDX-License-Identifier: MPL-2.0
import assert from 'node:assert/strict';
import test from 'node:test';
import {manifest, buildAndroid} from 'crisp-arcade/android';

test('Android exports a launcher and keeps the native service private and isolated', () => {
    const xml = manifest('org.example.my_game2', 'Ship <&> "space"');
    assert.match(xml, /android:label="Ship  space"/);
    assert.match(xml, /android:minSdkVersion="29"/);
    assert.match(xml, /android:targetSdkVersion="36"/);
    assert.match(xml, /GameActivity" android:exported="true"/);
    assert.match(xml, /GameService" android:exported="false"\s+android:isolatedProcess="true"/);
    assert.doesNotMatch(xml, /uses-permission|debuggable/);
});

test('reject invalid Android IDs and output types before invoking tools', async () => {
    for (const id of ['one', 'a.', 'a..b', 'a.2b', 'a.b"', 'a. b', 'a.b<', 'a.b/c']) {
        assert.throws(() => manifest(id, 'Check'), /application ID/);
    }
    if (process.platform === 'linux' && process.arch === 'x64') {
        await assert.rejects(buildAndroid('game.ts', 'index.html'), /\.apk/);
    }
});
