// SPDX-License-Identifier: MPL-2.0
import {execFileSync} from 'node:child_process';
import {constants} from 'node:fs';
import {copyFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {basename, extname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {nativeProject} from '../index.mjs';
import {directory, runtimeUnits} from '../compiled/build.mjs';
import {sha256} from '../setup.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const ndkVersion = '26.3.11579264';
const abis = {'arm64-v8a': 'aarch64-linux-android', x86_64: 'x86_64-linux-android'};

export function manifest (id, name) {
    if (!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(id)) throw new Error('Invalid Android application ID');
    const label = String(name).replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 60) || 'Arcade';
    return `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="${id}" android:versionCode="1" android:versionName="1.0">
    <uses-sdk android:minSdkVersion="29" android:targetSdkVersion="36"/>
    <application android:label="${label}" android:allowBackup="false" android:extractNativeLibs="false"
        android:theme="@android:style/Theme.Material.NoActionBar">
        <activity android:name="org.crisp.arcade.GameActivity" android:exported="true"
            android:configChanges="orientation|screenSize|smallestScreenSize|keyboardHidden|keyboard|navigation|uiMode">
            <intent-filter>
                <action android:name="android.intent.action.MAIN"/>
                <category android:name="android.intent.category.LAUNCHER"/>
            </intent-filter>
        </activity>
        <service android:name="org.crisp.arcade.GameService" android:exported="false"
            android:isolatedProcess="true" android:process=":game"/>
    </application>
</manifest>
`;
}

/** Local, debug-signed APK. No Gradle project, user-supplied shell command or release keys. */
export async function buildAndroid (input, output, id) {
    if (process.platform !== 'linux' || process.arch !== 'x64') throw new Error('Use an x86-64 Linux build host.');
    if (extname(output) !== '.apk') throw new Error('Choose a new .apk path.');
    const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
    if (!sdk) throw new Error('Set ANDROID_HOME to the Android SDK.');
    const tools = resolve(sdk, 'build-tools/35.0.0');
    const android = resolve(sdk, 'platforms/android-36/android.jar');
    const ndk = resolve(process.env.ANDROID_NDK_HOME || join(sdk, 'ndk', ndkVersion));
    const version = await readFile(join(ndk, 'source.properties'), 'utf8');
    if (!version.split(/\r?\n/).includes('Pkg.Revision = ' + ndkVersion)) throw new Error('Expected NDK ' + ndkVersion);
    const bin = join(ndk, 'toolchains/llvm/prebuilt/linux-x86_64/bin');
    const title = basename(input) === 'pxt.json' ? JSON.parse(await readFile(input, 'utf8')).name :
        basename(input, extname(input));
    id ??= 'org.crisp.arcade.game' + sha256(String(title)).slice(0, 16);
    const xml = manifest(id, title);
    const {c, notices, program} = await nativeProject(input);
    const work = await mkdtemp(join(tmpdir(), 'arcade-android-'));
    const run = (tool, args) => execFileSync(tool, args, {cwd: work, stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8'});
    const java = args => run('java', ['-XX:ActiveProcessorCount=1', '-Xmx512m', ...args]);
    try {
        await mkdir(join(work, 'assets'));
        await mkdir(join(work, 'classes'));
        await writeFile(join(work, 'assets/NOTICES.txt'), notices);
        await writeFile(join(work, 'AndroidManifest.xml'), xml);
        await writeFile(join(work, 'game.c'), c);
        run(join(tools, 'aapt2'), ['link', '-I', android, '--manifest', 'AndroidManifest.xml',
            '-A', 'assets', '-o', 'game.apk']);
        const files = (await readdir(here)).filter(file => file.endsWith('.java')).map(file => join(here, file));
        java(['-m', 'jdk.compiler/com.sun.tools.javac.Main', '-source', '8', '-target', '8',
            '-bootclasspath', join(tools, 'core-lambda-stubs.jar') + ':' + android, '-d', 'classes', ...files]);
        const path = 'classes/org/crisp/arcade';
        const classes = (await readdir(join(work, path))).filter(file => file.endsWith('.class'));
        java(['-cp', join(tools, 'lib/d8.jar'), 'com.android.tools.r8.D8', '--release', '--min-api', '29',
            '--lib', android, '--output', '.', ...classes.map(file => join(path, file))]);
        const units = runtimeUnits.filter(name => name !== 'host').map(name => join(directory, name + '.c'));
        const libraries = [];
        for (const [abi, triple] of Object.entries(abis)) {
            const folder = join('lib', abi);
            const library = join(folder, 'libgame.so');
            await mkdir(join(work, folder), {recursive: true});
            run(join(bin, 'clang'), ['--target=' + triple + '29', '-std=c11', '-O1', '-fPIC', '-shared',
                '-DARCADE_ISOLATED', '-fvisibility=hidden', '-I', directory, ...units, join(here, 'host.c'), 'game.c',
                '-Wl,--no-undefined,-z,max-page-size=16384,-soname,libgame.so', '-lm', '-o', library]);
            run(join(bin, 'llvm-strip'), ['--strip-unneeded', library]);
            libraries.push(library);
        }
        run('zip', ['-q', '-0', 'game.apk', 'classes.dex', ...libraries]);
        const align = join(tools, 'zipalign');
        run(align, ['-P', '16', '4', 'game.apk', 'aligned.apk']);
        // An ephemeral debug certificate cannot sign future updates. Never consult a release keystore.
        run('keytool', ['-genkeypair', '-keystore', 'debug.p12', '-storetype', 'PKCS12', '-alias', 'debug',
            '-storepass', 'android', '-keypass', 'android', '-dname', 'CN=Arcade Development', '-validity', '3650',
            '-keyalg', 'RSA', '-keysize', '2048']);
        const signer = ['-jar', join(tools, 'lib/apksigner.jar')];
        java([...signer, 'sign', '--ks', 'debug.p12', '--ks-pass', 'pass:android', '--v4-signing-enabled', 'false',
            '--out', 'signed.apk', 'aligned.apk']);
        java([...signer, 'verify', '--verbose', 'signed.apk']);
        run(align, ['-c', '-P', '16', '4', 'signed.apk']);
        const pkg = join(work, 'signed.apk');
        await copyFile(pkg, output, constants.COPYFILE_EXCL);
        return {id, abis: Object.keys(abis), ndkVersion, program, signing: 'ephemeral-debug', sha256: sha256(await readFile(pkg))};
    } finally {
        await rm(work, {recursive: true, force: true});
    }
}
