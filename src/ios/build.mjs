// SPDX-License-Identifier: MPL-2.0
import {execFileSync} from 'node:child_process';
import {copyFile, mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildWeb} from '../web/build.mjs';
import {sha256} from '../setup.mjs';

export async function buildIOS(input, output, target = 'simulator', id) {
    if (process.platform !== 'darwin') throw new Error('Use macOS with Xcode to build the iOS app.');
    if (!output.endsWith('.app')) throw new Error('Choose a new .app path.');
    if (!['simulator', 'device'].includes(target)) throw new Error('Choose simulator or device.');
    if (id !== undefined && !/^[a-z][a-z0-9]*(\.[a-z][a-z0-9-]*)+$/.test(id))
        throw new Error('Invalid iOS bundle identifier.');
    const sdk = target === 'simulator' ? 'iphonesimulator' : 'iphoneos';
    const arch = target === 'simulator' ? process.arch === 'arm64' ? 'arm64' : 'x86_64' : 'arm64';
    const tmp = await mkdtemp(join(tmpdir(), 'arcade-ios-'));
    try {
        const html = join(tmp, 'game.html');
        const {program, wasm} = await buildWeb(input, html);
        id ??= 'org.crisp.arcade.game' + program.sha256.slice(0, 16);
        const binary = join(tmp, 'Arcade');
        const driver = fileURLToPath(new URL('Arcade.m', import.meta.url));
        const minimum = target === 'simulator' ? '-mios-simulator-version-min=15.0' : '-miphoneos-version-min=15.0';
        execFileSync('xcrun', ['--sdk', sdk, 'clang', '-arch', arch, minimum,
            '-fobjc-arc', '-Wall', '-Wextra', '-framework', 'UIKit', '-framework', 'WebKit', '-framework', 'CoreGraphics', '-framework', 'Foundation', driver, '-o', binary]);
        await mkdir(output);
        try {
            await copyFile(html, join(output, 'game.html'));
            await copyFile(binary, join(output, 'Arcade'));
            await writeFile(join(output, 'Info.plist'), `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleExecutable</key><string>Arcade</string>
<key>CFBundleIdentifier</key><string>${id}</string>
<key>CFBundleDisplayName</key><string>Arcade</string>
<key>CFBundleShortVersionString</key><string>1.0</string>
<key>CFBundleVersion</key><string>1</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleSupportedPlatforms</key><array><string>${target === 'simulator' ? 'iPhoneSimulator' : 'iPhoneOS'}</string></array>
<key>MinimumOSVersion</key><string>15.0</string>
<key>UIDeviceFamily</key><array><integer>1</integer><integer>2</integer></array>
<key>UILaunchScreen</key><dict/>
<key>UISupportedInterfaceOrientations</key><array>
<string>UIInterfaceOrientationPortrait</string><string>UIInterfaceOrientationLandscapeLeft</string>
<string>UIInterfaceOrientationLandscapeRight</string>
</array>
</dict></plist>
`);
            if (target === 'simulator') execFileSync('codesign', ['--force', '--sign', '-', resolve(output)]);
            return {target, arch, id, program, wasm, executable: sha256(await readFile(join(output, 'Arcade')))};
        } catch (error) {
            await rm(output, {force: true, recursive: true});
            throw error;
        }
    } finally {
        await rm(tmp, {force: true, recursive: true});
    }
}
